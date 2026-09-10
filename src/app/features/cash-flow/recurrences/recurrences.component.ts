import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { parseApiError } from '../../../core/http/api-errors';
import { Account } from '../../../core/models/account.models';
import { Category } from '../../../core/models/cash-flow.models';
import {
  CreateRecurrencePayload,
  RecurrenceRule,
  UpdateRecurrencePayload,
} from '../../../core/models/recurrence.models';
import { AccountsService } from '../../../core/services/accounts.service';
import { CategoriesService } from '../../../core/services/categories.service';
import { RecurrencesService } from '../../../core/services/recurrences.service';
import { ToastService } from '../../../core/services/toast.service';
import { ControlA11yDirective } from '../../../shared/a11y/control-a11y.directive';
import { FormA11yDirective } from '../../../shared/a11y/form-a11y.directive';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { DecimalMaskDirective } from '../../../shared/directives/decimal-mask.directive';
import { CardComponent } from '../../../shared/components/card.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state.component';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import { ModalComponent } from '../../../shared/components/modal.component';
import { categoryColor } from '../../../shared/format/category-color';
import { decimalValidator, toApiDecimal } from '../../../shared/format/decimal-input';
import { idToControl, requireId, toId } from '../../../shared/format/id';
import { currentMonth, fullDate, toApiMonth } from '../../../shared/format/month';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { describeTransactionError } from '../utils/transaction-errors';
import { cadenceLabel, endLabel, horizonLabel } from './recurrence-copy';
import { CARD_MAX_START_DAY, cardStartDayRefusal, isCardStartDayInvalid } from './card-start-day';

/** A regra com o que a tela precisa para desenhar, resolvido uma vez. */
interface RuleRow {
  rule: RecurrenceRule;
  /**
   * ⚠️ Pode ser `undefined`, e a linha NÃO some por isso: a categoria de uma
   * regra suspensa por arquivamento não vem na lista ativa, e é justamente
   * essa a regra que mais precisa aparecer. Mesma lição do `listPositions`
   * da API — leitura de coleção não morre por causa de um item.
   */
  category: Category | undefined;
  /**
   * Resolvida com o `categoryId` da REGRA, e não com a categoria carregada:
   * a cor precisa sair igual mesmo quando a categoria não veio na lista (o
   * caso da arquivada), porque a paleta é derivada do id.
   */
  color: string;
  account: Account | undefined;
  cadence: string;
  end: string;
  horizon: string;
  suspended: boolean;
}

/** As duas formas de fim, mais a ausência das duas. */
type EndMode = 'never' | 'date' | 'count';

@Component({
  selector: 'app-recurrences',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ControlA11yDirective,
    FormA11yDirective,
    DecimalMaskDirective,
    ReactiveFormsModule,
    RouterLink,
    ModalComponent,
    FieldErrorsComponent,
    EmptyStateComponent,
    ButtonDirective,
    CardComponent,
    MoneyPipe,
  ],
  templateUrl: './recurrences.component.html',
  styleUrl: './recurrences.component.scss',
})
export class RecurrencesComponent {
  protected readonly dataBr = fullDate;
  protected readonly diaMaximoNoCartao = CARD_MAX_START_DAY;

  private readonly service = inject(RecurrencesService);
  private readonly toast = inject(ToastService);
  protected readonly categories = inject(CategoriesService);
  protected readonly accounts = inject(AccountsService);

  protected readonly rules = signal<RecurrenceRule[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly actionError = signal('');
  protected readonly busy = signal(false);
  protected readonly editing = signal<RecurrenceRule | null>(null);
  protected readonly creating = signal(false);
  protected readonly confirming = signal<RecurrenceRule | null>(null);
  protected readonly formError = signal(parseApiError(null));
  protected readonly endMode = signal<EndMode>('never');

  protected readonly form = inject(FormBuilder).nonNullable.group({
    type: ['EXPENSE', [Validators.required]],
    description: ['', [Validators.required]],
    accountId: ['', [Validators.required]],
    categoryId: ['', [Validators.required]],
    amount: ['', [Validators.required, decimalValidator]],
    intervalMonths: ['1', [Validators.required]],
    startDate: ['', [Validators.required]],
    firstDueDate: [''],
    endDate: [''],
    maxOccurrences: [''],
    notes: [''],
  });

  /**
   * ⚠️ SUSPENSA PRIMEIRO, e a ordenação é a feature.
   *
   * Uma regra que parou de gerar não avisa sozinha: a falta de um lançamento
   * não chama atenção como a presença chamaria, e quem só olha o total do mês
   * descobre semanas depois. Ela sobe para o topo da lista e leva a razão
   * escrita pela API junto — é o pior caso desta feature, e a tela existe em
   * parte para ele.
   */
  protected readonly rows = computed<RuleRow[]>(() => {
    const categorias = new Map(this.categories.categories().map((c) => [c.id, c]));
    const contas = new Map(this.accounts.accounts().map((a) => [a.id, a]));

    return this.rules()
      .map((rule) => ({
        rule,
        category: categorias.get(rule.categoryId),
        account: contas.get(rule.accountId),
        color: categoryColor({
          id: rule.categoryId,
          color: categorias.get(rule.categoryId)?.color ?? null,
        }),
        cadence: cadenceLabel(rule.intervalMonths),
        end: endLabel(rule),
        horizon: horizonLabel(rule),
        suspended: rule.suspendedAt !== null,
      }))
      .sort((a, b) => Number(b.suspended) - Number(a.suspended));
  });

  protected readonly suspendedCount = computed(
    () => this.rows().filter((row) => row.suspended).length,
  );

  /** A conta escolhida no formulário, para saber se é cartão. */
  protected readonly selectedAccount = computed<Account | undefined>(() => {
    const id = toId(this.accountControlValue());
    return id === null ? undefined : this.accounts.accounts().find((a) => a.id === id);
  });

  protected readonly isCard = computed(() => this.selectedAccount()?.type === 'CREDIT_CARD');

  /** Categorias do tipo escolhido, e só as ativas: arquivada não recebe nada. */
  protected readonly selectableCategories = computed<Category[]>(() => {
    const tipo = this.typeControlValue();
    return this.categories.categories().filter((c) => c.type === tipo && !c.archivedAt);
  });

  /** Contas ativas: a API recusa regra em conta arquivada com 409. */
  protected readonly selectableAccounts = computed<Account[]>(() =>
    this.accounts.accounts().filter((a) => !a.archivedAt),
  );

  /**
   * ⚠️ A RECUSA DO DIA 29 AO 31 EM CARTÃO, ANTES DO ENVIO.
   *
   * A API recusa com 400 e a razão escrita — é a única recusa deste bloco que
   * acontece com o formulário ABERTO. Repeti-la aqui não é duplicar regra de
   * negócio: é a diferença entre a pessoa descobrir enquanto escolhe a data e
   * descobrir depois de apertar Salvar. O 400 continua sendo a garantia, e a
   * frase dele é renderizada como veio se chegar.
   */
  protected readonly cardStartDayError = computed(() => {
    if (!this.isCard()) return '';
    return isCardStartDayInvalid(this.startDateControlValue()) ? cardStartDayRefusal() : '';
  });

  private readonly accountControlValue = signal('');
  private readonly typeControlValue = signal<'INCOME' | 'EXPENSE'>('EXPENSE');
  private readonly startDateControlValue = signal('');

  constructor() {
    /**
     * ⚠️ COM OS ARQUIVADOS, e não `ensureLoaded()` — defeito visto MEDINDO A
     * TELA em 10/09/2026: a regra suspensa mostrava "Conta —", justamente a
     * que mais precisa dizer de qual conta é. A conta que a suspendeu está
     * arquivada, e a lista padrão não a traz.
     *
     * Não afrouxa nada: quem oferece conta e categoria em formulário filtra
     * o arquivado por conta própria (`selectableAccounts`,
     * `selectableCategories`, e os `active`/`cash`/`cards` dos serviços). O
     * que muda é só o que a tela consegue NOMEAR.
     */
    this.categories.list(true).subscribe({ error: () => undefined });
    this.accounts.list(true).subscribe({ error: () => undefined });
    this.load();

    // Os três controles que mudam o RESTO do formulário: a conta decide se há
    // vencimento (cartão não tem), o tipo filtra as categorias, e o dia do
    // início pode colidir com a fatura.
    this.form.controls.accountId.valueChanges.subscribe((v) =>
      this.accountControlValue.set(v ?? ''),
    );
    this.form.controls.type.valueChanges.subscribe((v) => {
      this.typeControlValue.set((v as 'INCOME' | 'EXPENSE') ?? 'EXPENSE');
      // Categoria de outro tipo deixaria o corpo com um par impossível, que
      // a API recusa com 400 — melhor limpar do que mandar e traduzir.
      this.form.controls.categoryId.setValue('');
    });
    this.form.controls.startDate.valueChanges.subscribe((v) =>
      this.startDateControlValue.set(v ?? ''),
    );
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.service.list().subscribe({
      next: (data) => {
        this.rules.set(data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(
          describeTransactionError(error, 'Não foi possível carregar as regras.', 'estado'),
        );
        this.loading.set(false);
      },
    });
  }

  protected openCreate(): void {
    this.formError.set(parseApiError(null));
    this.endMode.set('never');
    this.form.reset({
      type: 'EXPENSE',
      description: '',
      accountId: '',
      categoryId: '',
      amount: '',
      intervalMonths: '1',
      startDate: primeiroDiaDoMesCorrente(),
      firstDueDate: '',
      endDate: '',
      maxOccurrences: '',
      notes: '',
    });
    this.editing.set(null);
    this.creating.set(true);
  }

  /**
   * ⚠️ NA EDIÇÃO SÓ APARECE O QUE É EDITÁVEL. A API recusa conta, tipo, passo
   * e início com 400 e a razão escrita — mostrar os campos desabilitados
   * convidaria a tentar; escondê-los sem dizer nada esconderia a regra. O
   * formulário mostra os quatro como TEXTO, com a frase que explica.
   */
  protected openEdit(rule: RecurrenceRule): void {
    this.formError.set(parseApiError(null));
    this.endMode.set(rule.endDate ? 'date' : rule.maxOccurrences ? 'count' : 'never');
    this.form.reset({
      type: rule.type,
      description: rule.description,
      accountId: idToControl(rule.accountId),
      categoryId: idToControl(rule.categoryId),
      amount: rule.amount,
      intervalMonths: String(rule.intervalMonths),
      startDate: rule.startDate,
      firstDueDate: rule.firstDueDate ?? '',
      endDate: rule.endDate ?? '',
      maxOccurrences: rule.maxOccurrences === null ? '' : String(rule.maxOccurrences),
      notes: rule.notes ?? '',
    });
    this.creating.set(false);
    this.editing.set(rule);
  }

  protected closeForm(): void {
    this.creating.set(false);
    this.editing.set(null);
  }

  protected save(): void {
    if (this.form.invalid || this.cardStartDayError()) {
      this.form.markAllAsTouched();
      return;
    }

    const alvo = this.editing();
    this.busy.set(true);
    this.formError.set(parseApiError(null));

    const request = alvo
      ? this.service.update(alvo.id, this.updatePayload())
      : this.service.create(this.createPayload());

    request.subscribe({
      next: (result) => {
        this.busy.set(false);
        this.closeForm();
        // O que a edição alcançou NÃO é dedutível da tela: as ocorrências
        // futuras já gravadas foram reescritas, e o número disso só a API
        // sabe. Dizer "salvo" e calar sobre as linhas seria esconder metade
        // do efeito.
        const alcance = (result as { seriesChange?: { updatedOccurrences: number } }).seriesChange;
        this.toast.show(
          alvo
            ? alcanceDaEdicao(alcance?.updatedOccurrences ?? 0)
            : 'Regra criada, e os lançamentos dos próximos meses já estão em Lançamentos.',
          'positive',
        );
        this.load();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.formError.set(
          parseApiError(error, [
            'description',
            'accountId',
            'categoryId',
            'amount',
            'startDate',
            'firstDueDate',
            'endDate',
            'maxOccurrences',
          ]),
        );
      },
    });
  }

  protected resume(rule: RecurrenceRule): void {
    this.busy.set(true);
    this.actionError.set('');
    this.service.resume(rule.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.toast.show('Regra retomada. Os lançamentos voltam a ser criados.', 'positive');
        this.load();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.actionError.set(
          describeTransactionError(error, 'Não foi possível retomar a regra.', 'estado'),
        );
      },
    });
  }

  protected remove(rule: RecurrenceRule): void {
    this.busy.set(true);
    this.actionError.set('');
    this.service.remove(rule.id).subscribe({
      next: (recibo) => {
        this.busy.set(false);
        this.confirming.set(null);
        // O recibo é o único registro que sobra: sem lixeira e sem desfazer,
        // o que a resposta não disser ninguém pergunta depois.
        this.toast.show(
          `Regra encerrada. ${contar(recibo.removedOccurrences, 'lançamento futuro saiu', 'lançamentos futuros saíram')} e o histórico ficou.`,
          'positive',
        );
        this.load();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.actionError.set(
          describeTransactionError(error, 'Não foi possível encerrar a regra.', 'estado'),
        );
      },
    });
  }

  private createPayload(): CreateRecurrencePayload {
    const valores = this.form.getRawValue();
    const payload: CreateRecurrencePayload = {
      type: valores.type as 'INCOME' | 'EXPENSE',
      description: valores.description.trim(),
      categoryId: requireId(valores.categoryId),
      accountId: requireId(valores.accountId),
      amount: toApiDecimal(valores.amount),
      intervalMonths: valores.intervalMonths === '12' ? 12 : 1,
      startDate: valores.startDate,
    };
    // Em cartão o campo é RECUSADO com 400: mandá-lo vazio ou preenchido dá
    // no mesmo erro, então ele simplesmente não vai.
    if (!this.isCard() && valores.firstDueDate) payload.firstDueDate = valores.firstDueDate;
    if (this.endMode() === 'date' && valores.endDate) payload.endDate = valores.endDate;
    if (this.endMode() === 'count' && valores.maxOccurrences) {
      payload.maxOccurrences = Number(valores.maxOccurrences);
    }
    if (valores.notes.trim()) payload.notes = valores.notes.trim();
    return payload;
  }

  private updatePayload(): UpdateRecurrencePayload {
    const valores = this.form.getRawValue();
    const modo = this.endMode();
    return {
      description: valores.description.trim(),
      categoryId: requireId(valores.categoryId),
      amount: toApiDecimal(valores.amount),
      // `null` é LIMPAR, e é assim que "sem fim" é dito: sem os nulos
      // explícitos, tirar a data de fim no formulário não tiraria nada.
      endDate: modo === 'date' && valores.endDate ? valores.endDate : null,
      maxOccurrences:
        modo === 'count' && valores.maxOccurrences ? Number(valores.maxOccurrences) : null,
      notes: valores.notes.trim() ? valores.notes.trim() : null,
    };
  }
}

/** A regra não pode começar num mês que já passou — a API recusa com 400. */
function primeiroDiaDoMesCorrente(): string {
  return toApiMonth(currentMonth());
}

function contar(quantidade: number, singular: string, plural: string): string {
  return `${quantidade} ${quantidade === 1 ? singular : plural}`;
}

function alcanceDaEdicao(quantas: number): string {
  if (quantas === 0) {
    return 'Regra salva. Nenhum lançamento futuro precisou mudar.';
  }
  return `Regra salva, e ${contar(quantas, 'lançamento futuro foi atualizado', 'lançamentos futuros foram atualizados')}. Os já pagos não mudaram.`;
}
