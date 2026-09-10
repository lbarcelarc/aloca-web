import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { parseApiError } from '../../../core/http/api-errors';
import { Budget, Category } from '../../../core/models/cash-flow.models';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import { ModalComponent } from '../../../shared/components/modal.component';
import { decimalValidator, toApiDecimal } from '../../../shared/format/decimal-input';
import { MonthPickerComponent } from '../../../shared/components/month-picker.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { BudgetsService } from '../../../core/services/budgets.service';
import { CardComponent } from '../../../shared/components/card.component';
import { CategoriesService } from '../../../core/services/categories.service';
import {
  currentMonth,
  monthLabel,
  safeMonth,
  shiftMonth,
  toApiMonth,
} from '../../../shared/format/month';
import { describeTransactionError } from '../utils/transaction-errors';
import { usageBarWidth, usageLabel, usageLevel, usageRatio } from '../utils/budget-usage';
import { EmptyStateComponent } from '../../../shared/components/empty-state.component';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { DecimalMaskDirective } from '../../../shared/directives/decimal-mask.directive';
import { categoryColor } from '../../../shared/format/category-color';
import { ControlA11yDirective } from '../../../shared/a11y/control-a11y.directive';
import { FormA11yDirective } from '../../../shared/a11y/form-a11y.directive';
import { idToControl, requireId } from '../../../shared/format/id';

/** Orçamento já com o que a tela precisa para desenhar a barra. */
interface BudgetRow {
  budget: Budget;
  width: number;
  /**
   * ⚠️ **`Label` no nome não é enfeite.** O campo carrega o texto PRONTO de
   * `usageLabel` — "150%", "—" —, e não o decimal do contrato. A varredura de
   * decimal cru (`copy.spec`) casa a folha `percent` e não vê tipo nenhum:
   * com o nome antigo ela acusava esta linha, que está certa. O nome é a
   * isenção, e ela é estrutural — voltar a chamá-lo de `percent` devolve a
   * acusação.
   */
  percentLabel: string;
  level: string;
}

@Component({
  selector: 'app-budget',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ControlA11yDirective,
    FormA11yDirective,
    DecimalMaskDirective,
    MonthPickerComponent,
    ReactiveFormsModule,
    ModalComponent,
    FieldErrorsComponent,
    MoneyPipe,
    EmptyStateComponent,
    ButtonDirective,
    RouterLink,
    CardComponent,
  ],
  templateUrl: './budget.component.html',
  styleUrl: './budget.component.scss',
})
export class BudgetComponent {
  /** Cor da categoria, resolvida — cinza para todas não é "cada uma tem a sua". */
  protected readonly cor = categoryColor;

  private readonly service = inject(BudgetsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly categories = inject(CategoriesService);

  private readonly params = toSignal(this.route.queryParamMap);
  protected readonly month = computed(() => safeMonth(this.params()?.get('month')));
  protected readonly label = computed(() => monthLabel(this.month()));

  protected readonly form = inject(FormBuilder).nonNullable.group({
    categoryId: ['', [Validators.required]],
    limitAmount: ['', [Validators.required, decimalValidator]],
  });

  protected readonly budgets = signal<Budget[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly actionError = signal('');
  protected readonly busy = signal(false);
  protected readonly editing = signal<Partial<Budget> | null>(null);
  protected readonly confirming = signal<Budget | null>(null);
  protected readonly formError = signal(parseApiError(null));

  /**
   * Só categoria de DESPESA. A tela já restringia por conta própria; desde
   * 10/09/2026 a API RECUSA com 400, então a restrição deixou de ser
   * convenção de UI e virou contrato — e o gasto de um orçamento de receita
   * seria sempre zero, porque `spent` passou a somar só despesa.
   */
  protected readonly candidates = computed<Category[]>(() => {
    const used = new Set(this.budgets().map((budget) => budget.categoryId));
    return this.categories.expenses().filter((category) => !used.has(category.id));
  });

  /** No modo edição a categoria já usada precisa continuar na lista. */
  protected readonly selectable = computed<Category[]>(() => {
    const current = this.editing()?.categoryId;
    if (!current) return this.candidates();
    const category = this.categories.expenses().find((item) => item.id === current);
    return category ? [category, ...this.candidates()] : this.candidates();
  });

  protected readonly rows = computed<BudgetRow[]>(() =>
    this.budgets().map((budget) => {
      const ratio = usageRatio(budget.spent, budget.limitAmount);
      return {
        budget,
        width: usageBarWidth(ratio),
        percentLabel: usageLabel(ratio),
        level: usageLevel(ratio),
      };
    }),
  );

  /**
   * ⚠️ EM MÊS FUTURO O GASTO É PREVISTO, e a tela precisa dizer isso.
   *
   * O número não mudou de conta: ele soma o que está LANÇADO naquela
   * competência. O que mudou foi quanto futuro existe lançado — a regra de
   * recorrência materializa as ocorrências até o horizonte, e o que antes era
   * "só parcela" virou "o aluguel dos próximos doze meses".
   *
   * "R$ 1.500,00 de R$ 2.000,00" em março de 2027 lido como gasto ACONTECIDO
   * é a leitura errada, e nada na tela a desmentia: mês futuro e mês corrente
   * desenham igual.
   *
   * ⚠️ **E o aviso só aparece quando o mês É futuro.** Uma frase que aparece
   * sempre deixa de ser lida — é a mesma razão pela qual o pendente do resumo
   * some quando é zero, e pela qual o aviso de estouro do cartão só sai
   * havendo estouro.
   */
  protected readonly isFuture = computed(() => this.month() > currentMonth());

  /**
   * O que o gasto NÃO responde, na frase da API — a MESMA do `byCategory`,
   * porque os dois são a mesma conta desde 10/09/2026.
   *
   * Sai UMA vez abaixo da lista, e não em cada cartão: a frase é idêntica em
   * todas as linhas, e repeti-la N vezes a transformaria em moldura. Lida do
   * PAYLOAD e não escrita aqui, para que reescrevê-la na API não deixe a tela
   * afirmando a versão antiga — foi assim que a classificação da recusa do
   * snapshot quebrou uma vez.
   */
  protected readonly doesNotAnswer = computed(() => this.budgets()[0]?.doesNotAnswer ?? '');

  constructor() {
    effect(() => this.load(this.month()));
    this.categories.ensureLoaded();
  }

  private load(month: string): void {
    this.loading.set(true);
    this.loadError.set('');
    this.service.list(month).subscribe({
      next: (budgets) => {
        this.budgets.set(budgets);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível carregar os orçamentos deste mês.');
      },
    });
  }

  protected step(delta: number): void {
    this.goTo(shiftMonth(this.month(), delta));
  }

  protected pick(month: string): void {
    this.goTo(month);
  }

  private goTo(month: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { month },
      queryParamsHandling: 'merge',
    });
  }

  protected openCreate(categoryId: number | null = null): void {
    this.form.reset({ categoryId: idToControl(categoryId), limitAmount: '' });
    this.formError.set(parseApiError(null));
    this.editing.set({});
  }

  protected openEdit(budget: Budget): void {
    this.form.reset({
      categoryId: idToControl(budget.categoryId),
      limitAmount: budget.limitAmount,
    });
    this.formError.set(parseApiError(null));
    this.editing.set(budget);
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;

    const { categoryId, limitAmount } = this.form.getRawValue();
    this.busy.set(true);
    // Upsert: uma linha por (categoria, mês) — salvar de novo troca o limite.
    this.service
      .upsert({
        categoryId: requireId(categoryId),
        referenceMonth: toApiMonth(this.month()),
        limitAmount: toApiDecimal(limitAmount),
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.editing.set(null);
          this.load(this.month());
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.formError.set(parseApiError(error, ['categoryId', 'limitAmount']));
        },
      });
  }

  protected remove(budget: Budget): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.service.remove(budget.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.confirming.set(null);
        this.load(this.month());
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.confirming.set(null);
        this.actionError.set(describeTransactionError(error, 'Não foi possível remover o limite.'));
      },
    });
  }
}
