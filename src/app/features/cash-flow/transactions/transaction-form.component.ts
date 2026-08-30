import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';
import { parseApiError } from '../../../core/http/api-errors';
import {
  CashFlowType,
  Category,
  CreateTransactionPayload,
  Transaction,
} from '../../../core/models/cash-flow.models';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import { ModalComponent } from '../../../shared/components/modal.component';
import {
  decimalValidator,
  maskDecimalBR,
  toApiDecimal,
} from '../../../shared/format/decimal-input';
import { CategoriesService } from '../../../core/services/categories.service';
import { AccountsService } from '../../../core/services/accounts.service';
import { ACCOUNT_TYPES, AccountType } from '../../../core/models/account.models';
import { CreateCardPurchasePayload } from '../../../core/models/cash-flow.models';
import { TransactionsService } from '../../../core/services/transactions.service';
import { describeTransactionError } from '../utils/transaction-errors';
import { monthOf } from '../../../shared/format/month';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { TermComponent } from '../../../shared/components/term.component';
import { DecimalMaskDirective } from '../../../shared/directives/decimal-mask.directive';
import { ControlA11yDirective } from '../../../shared/a11y/control-a11y.directive';
import { FormA11yDirective } from '../../../shared/a11y/form-a11y.directive';
import { idToControl, requireId, toId } from '../../../shared/format/id';

/**
 * `create` lança do zero; `edit` altera uma parcela/transação isolada; `series`
 * altera a parcela indicada e as futuras da mesma série.
 */
export type TransactionFormMode = 'create' | 'edit' | 'series';

const TITLES: Record<TransactionFormMode, string> = {
  create: 'Novo lançamento',
  edit: 'Editar lançamento',
  series: 'Editar série de parcelas',
};

@Component({
  selector: 'app-transaction-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ControlA11yDirective,
    FormA11yDirective,
    DecimalMaskDirective,
    TermComponent,
    ReactiveFormsModule,
    ModalComponent,
    FieldErrorsComponent,
    ButtonDirective,
  ],
  templateUrl: './transaction-form.component.html',
  styleUrl: './transaction-form.component.scss',
})
export class TransactionFormComponent implements OnInit {
  readonly mode = input.required<TransactionFormMode>();
  /** Alvo da edição; ignorado em `create`. */
  readonly transaction = input<Transaction | null>(null);
  /** Mês exibido na lista, usado como competência padrão do lançamento novo. */
  readonly month = input.required<string>();

  /**
   * As linhas que a API GRAVOU, não um aviso de que salvou.
   *
   * No cartão a compra vira uma linha por parcela, e cada uma com o
   * `competenceDate` já resolvido pela regra de fechamento — que é a única
   * fonte de verdade sobre em qual fatura ela caiu. Quem recebe RENDERIZA
   * esse mês; ninguém aqui recalcula a regra.
   */
  readonly saved = output<Transaction[]>();
  readonly dismissed = output<void>();

  private readonly builder = inject(FormBuilder);
  private readonly transactions = inject(TransactionsService);
  private readonly categories = inject(CategoriesService);
  protected readonly accounts = inject(AccountsService);

  protected readonly form = this.builder.nonNullable.group({
    type: ['EXPENSE' as CashFlowType],
    description: ['', [Validators.required]],
    categoryId: ['', [Validators.required]],
    accountId: ['', [Validators.required]],
    amount: ['', [Validators.required, decimalValidator]],
    competenceMonth: [''],
    dueDate: ['', [Validators.required]],
    /**
     * "JÁ PAGUEI / JÁ RECEBI" — o lançamento nasce pago quando já aconteceu.
     *
     * Tudo nascia PENDENTE e o saldo só se move com o que está pago, então
     * registrar o que já aconteceu — que é a maior parte do que se lança num
     * app de finanças pessoais — custava duas operações em dois lugares: salvar
     * aqui e depois achar a linha na lista para clicar em "Pagar". Medido em
     * 30/08/2026: um salário com vencimento HOJE entrava e ficava fora do
     * saldo, sem nada na tela dizendo por quê.
     *
     * O padrão sai da data, não de uma preferência: vencimento até hoje já
     * aconteceu, vencimento à frente ainda não. Enquanto ninguém tocar na
     * caixa, mudar o vencimento reavalia o padrão; depois de tocada, a escolha
     * é de quem tocou e nada a sobrescreve.
     */
    settleNow: [false],
    installmentTotal: [2, [Validators.required, Validators.min(2), Validators.max(360)]],
    notes: [''],
  });

  protected readonly categoryForm = this.builder.nonNullable.group({
    name: ['', [Validators.required]],
  });

  /**
   * Cadastro inline de conta, como já existe para categoria e corretora. Pede
   * o saldo inicial junto porque ele é obrigatório na API e é o único valor de
   * caixa que o sistema não deriva — criar a conta sem ele e "arrumar depois"
   * não existe: com o primeiro lançamento, o ponto de partida trava.
   */
  protected readonly accountForm = this.builder.nonNullable.group({
    name: ['', [Validators.required]],
    type: ['CHECKING' as AccountType, [Validators.required]],
    initialBalance: ['', [Validators.required, decimalValidator]],
    initialDate: [todayIso(), [Validators.required]],
  });

  protected readonly accountTypes = ACCOUNT_TYPES;

  protected readonly saving = signal(false);
  protected readonly submitError = signal('');
  protected readonly apiError = signal(parseApiError(null));
  protected readonly quickCategory = signal(false);
  protected readonly categoryError = signal('');
  protected readonly quickAccount = signal(false);
  protected readonly accountError = signal('');
  protected readonly installmentsOn = signal(false);

  /** Marcada pelo usuário: a partir daí o padrão por data não sobrescreve mais. */
  protected readonly settleTouched = signal(false);

  /** Linhas já criadas nesta tentativa — ver "RETENTATIVA NÃO RECRIA". */
  private readonly createdRows = signal<Transaction[]>([]);

  private readonly destroyRef = inject(DestroyRef);

  protected readonly settleLabel = computed(() =>
    this.typeSignal() === 'INCOME' ? 'Já recebi' : 'Já paguei',
  );

  /** Vencimento até hoje já aconteceu; à frente, não. */
  private happened(due: string | null | undefined): boolean {
    return !!due && due <= todayIso();
  }

  protected markSettleTouched(checked: boolean): void {
    this.settleTouched.set(true);
    this.form.controls.settleNow.setValue(checked);
  }

  /**
   * Marca como pagas as linhas recém-criadas, quando a caixa pede.
   *
   * `POST /transactions` e `POST /transactions/transfer` RECUSAM `paidAt` e
   * `status` com 400 `"property ... should not exist"` — medido em 30/08/2026
   * —, então não há como nascer pago em uma chamada só. A marcação é
   * `PATCH /transactions/:id/pay`, uma por linha.
   *
   * Falhar aqui NÃO desfaz o lançamento: ele existe e está pendente. Devolver
   * `settled: false` é o que faz a tela dizer isso em vez de fingir sucesso.
   */
  private settle(rows: Transaction[]): Observable<{ rows: Transaction[]; settled: boolean }> {
    const control = this.form.controls.settleNow;
    // Controle desabilitado (cartão, parcelamento, edição) sai do `value`.
    if (control.disabled || !control.value || rows.length === 0) {
      return of({ rows, settled: true });
    }
    const pending = rows.filter((row) => row.status !== 'PAID');
    if (pending.length === 0) return of({ rows, settled: true });

    return forkJoin(pending.map((row) => this.transactions.markPaid(row.id))).pipe(
      map((updated) => {
        const byId = new Map(updated.map((row) => [row.id, row]));
        return { rows: rows.map((row) => byId.get(row.id) ?? row), settled: true };
      }),
      catchError(() => of({ rows, settled: false })),
    );
  }

  protected readonly title = computed(() => TITLES[this.mode()]);

  /**
   * Tipo efetivo do lançamento: no modo `create` é o que está no formulário; na
   * edição é o da transação, que a API não deixa mudar.
   */
  private readonly typeSignal = signal<CashFlowType>('EXPENSE');
  protected readonly typeNoun = computed(() =>
    this.typeSignal() === 'INCOME' ? 'receita' : 'despesa',
  );
  protected readonly options = computed<Category[]>(() =>
    this.typeSignal() === 'INCOME' ? this.categories.incomes() : this.categories.expenses(),
  );

  /**
   * A conta escolhida é um cartão?
   *
   * É ISSO que decide a rota. `POST /transactions` responde 400 quando o
   * `accountId` é de cartão, apontando `/card-purchase` — e esse 400 nunca
   * pode chegar ao usuário: quem sabe o tipo da conta é a tela, e escolher a
   * rota errada de propósito para "ver o que a API diz" seria transformar uma
   * regra conhecida em erro de runtime.
   */
  /**
   * `toSignal` do `valueChanges`, e não `computed` sobre o controle:
   * `FormControl` não é signal, então um `computed` que lê `.value` calcula
   * uma vez e nunca mais — a tela não trocaria de rota ao escolher o cartão.
   */
  private readonly chosenAccount = toSignal(this.form.controls.accountId.valueChanges, {
    initialValue: this.form.controls.accountId.value,
  });

  protected readonly onCard = computed(() => {
    // O `<select>` devolve `string`; `account.id` é `number`. Sem a
    // conversão, `===` é sempre falso e a tela deixa de reconhecer o cartão:
    // a compra sairia pela rota de conta comum, que responde 400 apontando a
    // rota do cartão — o 400 que o front existe para não deixar acontecer.
    const escolhida = toId(this.chosenAccount());
    return this.mode() === 'create' && this.accounts.cards().some((c) => c.id === escolhida);
  });

  /**
   * ESTORNO — o `type: INCOME` da rota de cartão, com entrada própria.
   *
   * No cartão, "receita" não existe: o que volta é dinheiro que já tinha sido
   * gasto ali. Oferecer o rótulo genérico deixava o caminho existir na API e
   * não existir na tela — quem quisesse lançar um estorno teria de adivinhar
   * que "Receita" era ele.
   *
   * Medido contra a produção em 24/08/2026, com fechamento 25 e vencimento 5:
   *
   * - **O estorno cai na fatura da DATA dele**, pela mesma regra de fechamento
   *   da compra — NÃO na fatura aberta. Estorno em 20/08 (antes do fechamento)
   *   foi para a fatura de setembro; em 26/08 (depois), para a de outubro.
   * - **A categoria precisa ser de RECEITA.** Com categoria de despesa a API
   *   responde 400 `"O tipo da transação não corresponde ao tipo da
   *   categoria"` — o formulário já só oferece as de receita quando o tipo é
   *   estorno, então esse 400 não tem como chegar ao usuário.
   * - **O estorno pode zerar ou inverter a fatura**: `total` e `remaining`
   *   voltam NEGATIVOS quando o estorno supera as compras do mês. É crédito a
   *   favor, e a tela de faturas trata isso.
   */
  protected readonly refund = computed(() => this.onCard() && this.typeSignal() === 'INCOME');

  /**
   * No cartão a competência e o vencimento são DERIVADOS da regra de
   * fechamento: a tela pede a data da COMPRA e some com os outros dois, em vez
   * de mostrá-los desabilitados. Campo cinza sugere que um dia habilita.
   */
  protected readonly purchaseDate = this.builder.nonNullable.control(todayIso(), [
    Validators.required,
  ]);

  /**
   * A EXCLUSÃO DOS CAMPOS DERIVADOS É ESTRUTURAL, não visual.
   *
   * Antes eles saíam da tela com `[hidden]` e continuavam no formulário, com
   * `Validators.required` ativo — só não travavam o envio porque `ngOnInit` os
   * pré-preenche. Isso é disciplina, não garantia: qualquer caminho que
   * limpasse o vencimento (um `reset`, um valor inválido vindo da API, um
   * campo que amanhã nasça vazio) deixaria o formulário inválido por causa de
   * um campo que a tela não mostra e que a API RECUSA — erro sem lugar onde
   * aparecer.
   *
   * `disable()` tira o controle da validação E do `form.value`. Ele volta
   * sozinho quando a conta deixa de ser cartão.
   */
  constructor() {
    effect(() => {
      if (this.mode() !== 'create') return;
      const card = this.onCard();
      setEnabled(this.form.controls.competenceMonth, !card);
      setEnabled(this.form.controls.dueDate, !card);
      /**
       * A CAIXA NÃO EXISTE ONDE ELA NÃO TERIA O QUE FAZER — e `disable()`, não
       * `[hidden]`: controle desabilitado sai do `value`, então não há como o
       * envio carregar uma escolha que a tela não ofereceu.
       *
       * - **Cartão**: a compra já NASCE PAGA, uma linha por parcela. Marcar de
       *   novo não teria efeito, e oferecer a caixa sugeriria que sem ela a
       *   compra ficaria pendente.
       * - **Parcelamento**: "já paguei" sobre doze parcelas é ambíguo — marcar
       *   todas quitaria um ano de dívida futura de uma vez, e marcar só a
       *   primeira é regra que ninguém pediu. Fica de fora.
       */
      setEnabled(this.form.controls.settleNow, !card && !this.installmentsOn());
    });
  }

  ngOnInit(): void {
    this.categories.ensureLoaded();
    // Sem `includeArchived`: arquivada não pode ser oferecida em lançamento
    // novo, e a API recusa com 409 mesmo que a tela oferecesse.
    this.accounts.ensureLoaded();
    const target = this.transaction();

    if (this.mode() === 'create') {
      const due = this.defaultDueDate();
      this.form.patchValue({
        competenceMonth: this.month(),
        dueDate: due,
        settleNow: this.happened(due),
      });
      this.form.controls.installmentTotal.disable();
      // O padrão acompanha o vencimento ENQUANTO ninguém tocar na caixa. Sem
      // isto, mudar a data para o mês que vem deixaria "já paguei" marcado de
      // um estado anterior e quitaria uma conta que ainda não venceu.
      this.form.controls.dueDate.valueChanges
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((value) => {
          if (this.settleTouched()) return;
          this.form.controls.settleNow.setValue(this.happened(value), { emitEvent: false });
        });
      return;
    }

    if (!target) return;
    // Edição não muda situação: quem paga e despaga é a lista, com rotas
    // próprias (`/pay`, `/unpay`), e o `PATCH` de lançamento nem aceita o campo.
    this.form.controls.settleNow.disable();

    /**
     * ESTE FORMULÁRIO NÃO EDITA TRANSFERÊNCIA, e o `narrow` abaixo é onde
     * isso fica visível: `Transaction.type` passou a incluir `TRANSFER`, e
     * receita/despesa é o que este formulário sabe montar — ele exige
     * categoria, e a API recusa `categoryId` numa transferência com 400.
     *
     * Quem impede a abertura é a lista, que não oferece "Editar" em linha de
     * transferência. Aqui a conversão só garante que, se um dia oferecer, o
     * compilador reclame antes do usuário.
     */
    const kind: CashFlowType = target.type === 'TRANSFER' ? 'EXPENSE' : target.type;
    this.typeSignal.set(kind);
    this.form.patchValue({
      type: kind,
      description: target.description,
      // O controle guarda TEXTO (é o que o `<select>` devolve); o id que vem
      // da API é número. A conversão é nas duas pontas: aqui para dentro,
      // `requireId` na hora de montar o payload.
      categoryId: idToControl(target.categoryId),
      // `?? ''` porque conta virou nula do lado de fora do caixa (venda de
      // ativo). Este formulário nunca abre nesse caso — a linha vinculada a
      // operação não oferece edição —, e o fallback mantém o controle válido.
      accountId: idToControl(target.accountId),
      // A API devolve "1000.00"; o campo é mascarado em pt-BR, e sem
      // passar pela máscara o valor aparecia cru na edição.
      amount: maskDecimalBR(target.amount),
      competenceMonth: monthOf(target.competenceDate),
      dueDate: target.dueDate.slice(0, 10),
      notes: target.notes ?? '',
    });
    this.form.controls.installmentTotal.disable();

    // Campos que a API não aceita no modo: fora do formulário, não só escondidos.
    if (this.mode() === 'series') {
      this.form.controls.amount.disable();
      this.form.controls.dueDate.disable();
    }
    this.form.controls.type.disable();
    this.form.controls.competenceMonth.disable();
  }

  /** Trocar o tipo invalida a categoria escolhida, que é do tipo anterior. */
  protected syncCategory(): void {
    this.typeSignal.set(this.form.controls.type.value);
    this.form.controls.categoryId.setValue('');
    /**
     * Estorno não é parcelado por este formulário.
     *
     * A API ACEITA `installmentTotal` num estorno — medido: um estorno de
     * 30,00 em 3x virou 10,00 em três faturas seguidas. Só que ninguém pede
     * isso, e o caminho perigoso é o silencioso: quem marcou "Parcelar" para
     * uma compra e depois trocou para estorno partiria a devolução em três
     * faturas sem ter pedido. Desligar aqui é o que impede o parcelamento
     * herdado; o campo também some da tela enquanto o tipo for estorno.
     */
    if (this.refund() && this.installmentsOn()) this.toggleInstallments();
  }

  protected toggleInstallments(): void {
    const next = !this.installmentsOn();
    this.installmentsOn.set(next);
    if (next) {
      this.form.controls.installmentTotal.enable();
    } else {
      this.form.controls.installmentTotal.disable();
    }
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    this.submitError.set('');
    this.apiError.set(parseApiError(null));
    // No cartão a data da compra é o único campo de data, e é ela que decide a
    // fatura: entra na validação no lugar dos dois que saíram do formulário.
    if (this.onCard()) this.purchaseDate.markAsTouched();
    if (this.form.invalid || this.saving()) return;
    if (this.onCard() && this.purchaseDate.invalid) return;

    this.saving.set(true);

    /**
     * RETENTATIVA NÃO RECRIA.
     *
     * O lançamento e a marcação de pagamento são duas requisições, e a segunda
     * pode falhar sozinha. Se ela falhar, o diálogo fica aberto com o erro — e
     * clicar em "Salvar" de novo precisa retomar do meio, não gravar um
     * segundo lançamento. `createdRows` é o que guarda esse meio.
     */
    const created = this.createdRows();
    const create$: Observable<Transaction[]> =
      created.length > 0
        ? of(created)
        : this.request().pipe(
            // `card-purchase` devolve ARRAY (uma linha por parcela); as demais
            // rotas devolvem a linha só. Normaliza para quem recebe não
            // precisar saber por qual rota foi.
            map((result) =>
              (Array.isArray(result) ? (result as Transaction[]) : [result as Transaction]).filter(
                Boolean,
              ),
            ),
            tap((rows) => this.createdRows.set(rows)),
          );

    create$.pipe(switchMap((rows) => this.settle(rows))).subscribe({
      next: ({ rows, settled }) => {
        this.saving.set(false);
        if (!settled) {
          this.submitError.set(
            'O lançamento foi salvo, mas não foi possível marcá-lo como pago — ele está PENDENTE na lista. Salvar de novo só tenta a marcação; não cria outro lançamento.',
          );
          return;
        }
        this.createdRows.set([]);
        this.saved.emit(rows);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.submitError.set(
          describeTransactionError(error, 'Não foi possível salvar o lançamento.'),
        );
        // Só os erros por campo: o resto já está resumido em `submitError`, e
        // repetir a frase crua embaixo mostraria a mesma recusa duas vezes.
        const { fields } = parseApiError(error, [
          'description',
          'categoryId',
          'accountId',
          'amount',
          'competenceDate',
          'dueDate',
          'installmentTotal',
        ]);
        this.apiError.set({ fields, general: [] });
      },
    });
  }

  /** Cada modo fala com um endpoint diferente; o retorno só é usado como sinal. */
  private request(): Observable<unknown> {
    const value = this.form.getRawValue();
    const notes = value.notes.trim();
    const target = this.transaction();

    if (this.mode() === 'series') {
      return this.transactions.updateSeries(target!.id, {
        description: value.description,
        categoryId: requireId(value.categoryId),
        notes,
      });
    }

    if (this.mode() === 'edit') {
      return this.transactions.update(target!.id, {
        description: value.description,
        categoryId: requireId(value.categoryId),
        accountId: requireId(value.accountId),
        amount: toApiDecimal(value.amount),
        dueDate: value.dueDate,
        notes,
      });
    }

    if (this.onCard()) {
      const card: CreateCardPurchasePayload = {
        type: value.type,
        description: value.description,
        categoryId: requireId(value.categoryId),
        accountId: requireId(value.accountId),
        amount: toApiDecimal(value.amount),
        purchaseDate: this.purchaseDate.value,
      };
      if (this.installmentsOn()) card.installmentTotal = Number(value.installmentTotal);
      if (notes) card.notes = notes;
      return this.transactions.cardPurchase(card);
    }

    const payload: CreateTransactionPayload = {
      type: value.type,
      description: value.description,
      categoryId: requireId(value.categoryId),
      accountId: requireId(value.accountId),
      amount: toApiDecimal(value.amount),
      competenceDate: `${value.competenceMonth}-01`,
      dueDate: value.dueDate,
    };
    if (this.installmentsOn()) payload.installmentTotal = Number(value.installmentTotal);
    if (notes) payload.notes = notes;
    return this.transactions.create(payload);
  }

  protected createCategory(): void {
    if (this.categoryForm.invalid) return;
    this.categoryError.set('');
    this.categories
      .create({ name: this.categoryForm.getRawValue().name, type: this.typeSignal() })
      .subscribe({
        next: (created) => {
          this.form.controls.categoryId.setValue(idToControl(created.id));
          this.categoryForm.reset({ name: '' });
          this.quickCategory.set(false);
        },
        error: (error: unknown) =>
          this.categoryError.set(
            describeTransactionError(error, 'Não foi possível cadastrar a categoria.'),
          ),
      });
  }

  protected createAccount(): void {
    this.accountForm.markAllAsTouched();
    if (this.accountForm.invalid) return;
    this.accountError.set('');
    const value = this.accountForm.getRawValue();
    this.accounts
      .create({
        name: value.name,
        type: value.type,
        initialBalance: toApiDecimal(value.initialBalance),
        initialDate: value.initialDate,
      })
      .subscribe({
        next: (created) => {
          this.form.controls.accountId.setValue(idToControl(created.id));
          this.accountForm.reset({
            name: '',
            type: 'CHECKING',
            initialBalance: '',
            initialDate: todayIso(),
          });
          this.quickAccount.set(false);
        },
        error: (error: unknown) =>
          this.accountError.set(
            describeTransactionError(error, 'Não foi possível cadastrar a conta.'),
          ),
      });
  }

  /**
   * Vencimento sugerido: hoje quando o mês exibido é o corrente, dia 1 do mês
   * exibido caso contrário — sempre dentro do mês que o usuário está olhando.
   */
  private defaultDueDate(): string {
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    return monthOf(iso) === this.month() ? iso : `${this.month()}-01`;
  }
}

/**
 * Liga/desliga um controle sem repetir o estado atual — `enable()` e
 * `disable()` disparam `valueChanges`, e chamá-los de novo a cada
 * recomputação seria ruído em quem escuta.
 */
function setEnabled(control: AbstractControl, enabled: boolean): void {
  if (enabled === control.enabled) return;
  if (enabled) control.enable();
  else control.disable();
}

/** Hoje em `YYYY-MM-DD`, para o saldo inicial da conta criada inline. */
function todayIso(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}
