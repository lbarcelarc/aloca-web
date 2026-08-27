import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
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
import {
  decimalValidator,
  maskDecimalBR,
  toApiDecimal,
} from '../../../shared/format/decimal-input';
import { describeTransactionError } from '../utils/transaction-errors';
import { Transaction } from '../../../core/models/cash-flow.models';
import { ControlA11yDirective } from '../../../shared/a11y/control-a11y.directive';
import { FormA11yDirective } from '../../../shared/a11y/form-a11y.directive';
import { idToControl, requireId } from '../../../shared/format/id';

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
    ControlA11yDirective,
    FormA11yDirective,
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
  /**
   * Transferência sendo EDITADA. Nulo cria uma nova.
   *
   * A API aceita `PATCH` numa transferência — medido em 24/08/2026:
   * descrição, valor e vencimento respondem 200. O que ela recusa é
   * `categoryId` ("Transferência não tem categoria") e origem igual a
   * destino. Por isso o par de contas fica FORA da edição: ele define qual é
   * o movimento, e trocá-lo é outra transferência, não a mesma corrigida.
   */
  readonly transaction = input<Transaction | null>(null);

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

  protected readonly isEdit = computed(() => this.transaction() !== null);
  protected readonly title = computed(() =>
    this.isEdit() ? 'Editar transferência' : 'Transferir entre contas',
  );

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
    effect(() => {
      const target = this.transaction();
      if (!target) return;
      this.form.patchValue({
        fromAccountId: idToControl(target.accountId),
        toAccountId: idToControl(target.destinationAccountId),
        // A API devolve "1000.00"; o campo é mascarado em pt-BR, e sem
        // passar pela máscara o valor aparecia cru na edição.
        amount: maskDecimalBR(target.amount),
        description: target.description,
        dueDate: target.dueDate.slice(0, 10),
        notes: target.notes ?? '',
      });
      // O par de contas sai do formulário — desabilitado, não só somente
      // leitura: assim ele fica fora da validação e do valor enviado.
      this.form.controls.fromAccountId.disable();
      this.form.controls.toAccountId.disable();
    });
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    this.submitError.set('');
    this.apiError.set(parseApiError(null));
    if (this.form.invalid || this.sameAccount() || this.saving()) return;

    const value = this.form.getRawValue();
    const notes = value.notes.trim();
    const target = this.transaction();

    this.saving.set(true);
    const request = target
      ? // Só o que a API aceita mudar numa transferência. O par de contas não
        // entra: ele é a identidade do movimento.
        this.transactions.update(target.id, {
          description: value.description,
          amount: toApiDecimal(value.amount),
          dueDate: value.dueDate,
          notes,
        })
      : this.transactions.transfer({
          fromAccountId: requireId(value.fromAccountId),
          toAccountId: requireId(value.toAccountId),
          amount: toApiDecimal(value.amount),
          description: value.description,
          // A competência de uma transferência é o mês do próprio movimento:
          // não há compra a alocar em outro mês, como numa fatura.
          competenceDate: `${value.dueDate.slice(0, 7)}-01`,
          dueDate: value.dueDate,
          ...(notes ? { notes } : {}),
        });

    request.subscribe({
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
