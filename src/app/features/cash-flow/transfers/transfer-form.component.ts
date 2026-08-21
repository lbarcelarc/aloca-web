import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { parseApiError } from '../../../core/http/api-errors';
import { AccountsService } from '../../../core/services/accounts.service';
import { TransactionsService } from '../../../core/services/transactions.service';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import { ModalComponent } from '../../../shared/components/modal.component';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { DecimalMaskDirective } from '../../../shared/directives/decimal-mask.directive';
import { decimalValidator, toApiDecimal } from '../../../shared/format/decimal-input';
import { describeTransactionError } from '../utils/transaction-errors';

/**
 * Transferência entre contas próprias.
 *
 * NÃO É RECEITA NEM DESPESA, e a tela precisa dizer isso — é o mesmo dinheiro
 * mudando de lugar. Sem essa frase, a pessoa procura a transferência no gasto
 * do mês, não acha, e conclui que o app perdeu um lançamento. Por isso o aviso
 * é permanente no formulário, e não uma nota de rodapé.
 *
 * Não tem categoria e não parcela: a API tem endpoint e DTO próprios,
 * justamente porque os campos são incompatíveis com os de um lançamento.
 *
 * Nasce PENDENTE. O dinheiro só troca de conta no saldo quando ela é marcada
 * como paga — igual a qualquer lançamento, e pela mesma razão: o saldo conta o
 * que se moveu, não o que se pretende mover.
 */
@Component({
  selector: 'app-transfer-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    ModalComponent,
    FieldErrorsComponent,
    ButtonDirective,
    DecimalMaskDirective,
  ],
  templateUrl: './transfer-form.component.html',
  styleUrl: './transfer-form.component.scss',
})
export class TransferFormComponent {
  /** Mês exibido na lista, usado como competência padrão. */
  readonly saved = output<void>();
  readonly dismissed = output<void>();

  private readonly builder = inject(FormBuilder);
  private readonly transactions = inject(TransactionsService);
  protected readonly accounts = inject(AccountsService);

  protected readonly form = this.builder.nonNullable.group({
    fromAccountId: ['', [Validators.required]],
    toAccountId: ['', [Validators.required]],
    amount: ['', [Validators.required, decimalValidator]],
    description: ['', [Validators.required]],
    dueDate: [todayIso(), [Validators.required]],
    notes: [''],
  });

  protected readonly saving = signal(false);
  protected readonly submitError = signal('');
  protected readonly apiError = signal(parseApiError(null));

  /**
   * Origem e destino iguais é recusado pela API com 400 — e pelo banco, com um
   * CHECK. A tela avisa antes de gastar a viagem.
   */
  protected readonly sameAccount = computed(() => {
    const { fromAccountId, toAccountId } = this.form.getRawValue();
    return !!fromAccountId && fromAccountId === toAccountId;
  });

  constructor() {
    this.accounts.ensureLoaded();
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    this.submitError.set('');
    this.apiError.set(parseApiError(null));
    if (this.form.invalid || this.sameAccount() || this.saving()) return;

    const value = this.form.getRawValue();
    const notes = value.notes.trim();

    this.saving.set(true);
    this.transactions
      .transfer({
        fromAccountId: value.fromAccountId,
        toAccountId: value.toAccountId,
        amount: toApiDecimal(value.amount),
        description: value.description,
        // A competência de uma transferência é o mês do próprio movimento:
        // não há compra a alocar em outro mês, como numa fatura.
        competenceDate: `${value.dueDate.slice(0, 7)}-01`,
        dueDate: value.dueDate,
        ...(notes ? { notes } : {}),
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.saved.emit();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.submitError.set(
            describeTransactionError(error, 'Não foi possível registrar a transferência.'),
          );
          const { fields } = parseApiError(error, [
            'fromAccountId',
            'toAccountId',
            'amount',
            'description',
            'dueDate',
          ]);
          this.apiError.set({ fields, general: [] });
        },
      });
  }
}

/** Hoje em `YYYY-MM-DD`. */
function todayIso(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}
