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
import { ActivatedRoute, Router } from '@angular/router';
import { parseApiError } from '../../../core/http/api-errors';
import { Budget, Category } from '../../../core/models/cash-flow.models';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import { ModalComponent } from '../../../shared/components/modal.component';
import { decimalValidator, toApiDecimal } from '../../../shared/format/decimal-input';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { BudgetsService } from '../../../core/services/budgets.service';
import { CategoriesService } from '../services/categories.service';
import { monthLabel, safeMonth, shiftMonth, toApiMonth } from '../../../shared/format/month';
import { describeTransactionError } from '../utils/transaction-errors';
import { usageBarWidth, usageLabel, usageLevel, usageRatio } from '../utils/budget-usage';

/** Orçamento já com o que a tela precisa para desenhar a barra. */
interface BudgetRow {
  budget: Budget;
  width: number;
  percent: string;
  level: string;
}

@Component({
  selector: 'app-budget',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ModalComponent, FieldErrorsComponent, MoneyPipe],
  template: `
    <header class="page-header">
      <div class="month-nav">
        <button type="button" class="btn secondary" aria-label="Mês anterior" (click)="step(-1)">
          ‹
        </button>
        <h1>{{ label() }}</h1>
        <button type="button" class="btn secondary" aria-label="Próximo mês" (click)="step(1)">
          ›
        </button>
        <input type="month" [value]="month()" aria-label="Escolher mês" (change)="pick($event)" />
      </div>
      <button
        type="button"
        class="btn"
        [disabled]="candidates().length === 0"
        (click)="openCreate()"
      >
        Definir limite
      </button>
    </header>

    <p class="muted intro">
      O gasto vem calculado pela API e conta tudo que está <strong>lançado</strong> no mês,
      inclusive o que ainda não foi pago. Só categorias de despesa têm limite.
    </p>

    @if (actionError()) {
      <p class="form-error" role="alert">{{ actionError() }}</p>
    }

    @if (loading()) {
      <p class="muted">Carregando…</p>
    } @else if (loadError()) {
      <p class="form-error" role="alert">{{ loadError() }}</p>
    } @else if (rows().length === 0) {
      <div class="empty-state">
        <h2>Nenhum limite definido em {{ label().toLowerCase() }}</h2>
        <p>
          Defina um limite mensal por categoria de despesa para acompanhar quanto do previsto já foi
          consumido. O limite vale para o mês escolhido.
        </p>
        @if (categories.expenses().length === 0) {
          <p class="muted">Cadastre uma categoria de despesa antes de definir limites.</p>
        } @else {
          <button type="button" class="btn" (click)="openCreate()">Definir limite</button>
        }
      </div>
    } @else {
      <ul class="budgets">
        @for (row of rows(); track row.budget.id) {
          <li>
            <header>
              <span class="name">
                <span
                  class="dot"
                  [style.background]="row.budget.category.color ?? '#9ca3af'"
                ></span>
                {{ row.budget.category.name }}
              </span>
              <span class="actions">
                <button type="button" class="btn link" (click)="openEdit(row.budget)">
                  Alterar limite
                </button>
                &nbsp;·&nbsp;
                <button type="button" class="btn link" (click)="confirming.set(row.budget)">
                  Remover
                </button>
              </span>
            </header>

            <!-- Os valores da API vêm primeiro e maiores: são a informação
                 financeira. A porcentagem é só o rótulo da barra. -->
            <p class="amounts">
              <strong>{{ row.budget.spent | money }}</strong>
              <span class="muted">de {{ row.budget.limitAmount | money }}</span>
            </p>

            <div class="track" role="presentation">
              <div class="fill" [class]="row.level" [style.width.%]="row.width"></div>
            </div>
            <p class="percent muted">{{ row.percent }} do limite</p>
          </li>
        }
      </ul>
    }

    @if (candidates().length > 0 && rows().length > 0) {
      <p class="muted remaining">
        Sem limite neste mês:
        @for (category of candidates(); track category.id) {
          <button type="button" class="btn link" (click)="openCreate(category.id)">
            {{ category.name }}
          </button>
        }
      </p>
    }

    @if (editing() !== null) {
      <app-modal
        [title]="editing()?.id ? 'Alterar limite' : 'Definir limite'"
        (dismiss)="editing.set(null)"
      >
        <form [formGroup]="form" (ngSubmit)="save()">
          @if (formError().general.length) {
            <div class="form-error" role="alert">
              @for (message of formError().general; track message) {
                <p>{{ message }}</p>
              }
            </div>
          }

          <div class="field">
            <label for="budget-category">Categoria</label>
            <select id="budget-category" formControlName="categoryId">
              <option value="">Selecione…</option>
              @for (category of selectable(); track category.id) {
                <option [value]="category.id">{{ category.name }}</option>
              }
            </select>
            <span class="hint">Apenas categorias de despesa.</span>
            @if (form.controls.categoryId.touched && form.controls.categoryId.invalid) {
              <app-field-errors [messages]="['Escolha uma categoria.']" />
            }
            <app-field-errors [messages]="formError().fields['categoryId'] ?? []" />
          </div>

          <div class="field">
            <label for="budget-limit">Limite para {{ label().toLowerCase() }}</label>
            <input
              id="budget-limit"
              type="text"
              inputmode="decimal"
              formControlName="limitAmount"
            />
            @if (form.controls.limitAmount.touched && form.controls.limitAmount.errors; as errors) {
              <app-field-errors
                [messages]="[
                  errors['required']
                    ? 'Informe o limite.'
                    : 'Use apenas números, com vírgula ou ponto decimal.',
                ]"
              />
            }
            <app-field-errors [messages]="formError().fields['limitAmount'] ?? []" />
          </div>

          <div class="form-actions">
            <button type="button" class="btn secondary" (click)="editing.set(null)">
              Cancelar
            </button>
            <button type="submit" class="btn" [disabled]="busy()">
              {{ busy() ? 'Salvando…' : 'Salvar' }}
            </button>
          </div>
        </form>
      </app-modal>
    }

    @if (confirming(); as target) {
      <app-modal title="Remover limite" (dismiss)="confirming.set(null)">
        <p>
          Remover o limite de <strong>{{ target.category.name }}</strong> em
          {{ label().toLowerCase() }}? Os lançamentos da categoria não são afetados.
        </p>
        <div class="form-actions">
          <button type="button" class="btn secondary" (click)="confirming.set(null)">Voltar</button>
          <button type="button" class="btn danger" [disabled]="busy()" (click)="remove(target)">
            Remover
          </button>
        </div>
      </app-modal>
    }
  `,
  styles: `
    .month-nav {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .month-nav h1 {
      min-width: 11rem;
      margin: 0;
      font-size: 1.375rem;
    }
    .month-nav .btn {
      padding: 0.35rem 0.7rem;
      font-size: 1rem;
    }
    .month-nav input {
      padding: 0.4rem 0.5rem;
      border: 1px solid #d1d5db;
      border-radius: 8px;
      font-family: inherit;
      font-size: 0.875rem;
    }
    .intro {
      margin: -0.5rem 0 1.25rem;
      font-size: 0.875rem;
      max-width: 46rem;
    }
    ul.budgets {
      display: grid;
      gap: 1rem;
      grid-template-columns: repeat(auto-fill, minmax(20rem, 1fr));
      margin: 0;
      padding: 0;
      list-style: none;
    }
    ul.budgets li {
      padding: 1rem 1.25rem;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      background: #fff;
    }
    ul.budgets header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 0.5rem;
    }
    .name {
      font-weight: 600;
    }
    .dot {
      display: inline-block;
      width: 0.625rem;
      height: 0.625rem;
      margin-right: 0.5rem;
      border-radius: 999px;
    }
    .amounts {
      margin: 0 0 0.5rem;
      font-size: 1.0625rem;
      font-variant-numeric: tabular-nums;
    }
    .amounts strong {
      margin-right: 0.35rem;
    }
    .amounts .muted {
      font-size: 0.875rem;
    }
    .track {
      height: 0.5rem;
      border-radius: 999px;
      background: #f1f3f5;
      overflow: hidden;
    }
    .fill {
      height: 100%;
      background: #1d4ed8;
    }
    .fill.near {
      background: #b45309;
    }
    .fill.over {
      background: #b3261e;
    }
    .percent {
      margin: 0.35rem 0 0;
      font-size: 0.75rem;
    }
    .remaining {
      margin-top: 1.5rem;
      font-size: 0.875rem;
    }
    .remaining .btn.link + .btn.link {
      margin-left: 0.5rem;
    }
  `,
})
export class BudgetComponent {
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
   * A API aceita orçamento em categoria de receita, mas "limite de gasto" só
   * tem sentido em despesa — a UI restringe de propósito.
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
        percent: usageLabel(ratio),
        level: usageLevel(ratio),
      };
    }),
  );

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

  protected pick(event: Event): void {
    this.goTo(safeMonth((event.target as HTMLInputElement).value));
  }

  private goTo(month: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { month },
      queryParamsHandling: 'merge',
    });
  }

  protected openCreate(categoryId = ''): void {
    this.form.reset({ categoryId, limitAmount: '' });
    this.formError.set(parseApiError(null));
    this.editing.set({});
  }

  protected openEdit(budget: Budget): void {
    this.form.reset({ categoryId: budget.categoryId, limitAmount: budget.limitAmount });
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
        categoryId,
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
