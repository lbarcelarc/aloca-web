import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { parseApiError } from '../../../core/http/api-errors';
import {
  CashFlowType,
  Category,
  CreateTransactionPayload,
  Transaction,
} from '../../../core/models/cash-flow.models';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import { ModalComponent } from '../../../shared/components/modal.component';
import { decimalValidator, toApiDecimal } from '../../../shared/format/decimal-input';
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

  readonly saved = output<void>();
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

  protected readonly onCard = computed(() =>
    this.accounts.cards().some((account) => account.id === this.chosenAccount()),
  );

  /**
   * No cartão a competência e o vencimento são DERIVADOS da regra de
   * fechamento: a tela pede a data da COMPRA e some com os outros dois, em vez
   * de mostrá-los desabilitados. Campo cinza sugere que um dia habilita.
   */
  protected readonly purchaseDate = this.builder.nonNullable.control(todayIso());

  ngOnInit(): void {
    this.categories.ensureLoaded();
    // Sem `includeArchived`: arquivada não pode ser oferecida em lançamento
    // novo, e a API recusa com 409 mesmo que a tela oferecesse.
    this.accounts.ensureLoaded();
    const target = this.transaction();

    if (this.mode() === 'create') {
      this.form.patchValue({
        competenceMonth: this.month(),
        dueDate: this.defaultDueDate(),
      });
      this.form.controls.installmentTotal.disable();
      return;
    }

    if (!target) return;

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
      categoryId: target.categoryId ?? '',
      // `?? ''` porque conta virou nula do lado de fora do caixa (venda de
      // ativo). Este formulário nunca abre nesse caso — a linha vinculada a
      // operação não oferece edição —, e o fallback mantém o controle válido.
      accountId: target.accountId ?? '',
      amount: target.amount,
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
    if (this.form.invalid || this.saving()) return;

    this.saving.set(true);
    this.request().subscribe({
      next: () => {
        this.saving.set(false);
        this.saved.emit();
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
        categoryId: value.categoryId,
        notes,
      });
    }

    if (this.mode() === 'edit') {
      return this.transactions.update(target!.id, {
        description: value.description,
        categoryId: value.categoryId,
        accountId: value.accountId,
        amount: toApiDecimal(value.amount),
        dueDate: value.dueDate,
        notes,
      });
    }

    if (this.onCard()) {
      const card: CreateCardPurchasePayload = {
        type: value.type,
        description: value.description,
        categoryId: value.categoryId,
        accountId: value.accountId,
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
      categoryId: value.categoryId,
      accountId: value.accountId,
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
          this.form.controls.categoryId.setValue(created.id);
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
          this.form.controls.accountId.setValue(created.id);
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

/** Hoje em `YYYY-MM-DD`, para o saldo inicial da conta criada inline. */
function todayIso(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}
