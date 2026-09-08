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
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { Operation, UpdateOperationResult } from '../../../core/models/portfolio.models';
import { AccountsService } from '../../../core/services/accounts.service';
import { ModalComponent } from '../../../shared/components/modal.component';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { DecimalMaskDirective } from '../../../shared/directives/decimal-mask.directive';
import { toDisplayDecimal } from '../../../shared/format/decimal-input';
import { OperationsService } from '../services/operations.service';
import { describeOperationUpdateError } from '../utils/operation-errors';
import {
  buildUpdatePayload,
  isTrade,
  linkedAccountId,
  linkedPaymentDate,
} from './operation-edit-payload';
import { OPERATION_DATES, OPERATION_TYPE_LABELS, isProvento, movesCash } from './operation-fields';
import { ControlA11yDirective } from '../../../shared/a11y/control-a11y.directive';
import { FormA11yDirective } from '../../../shared/a11y/form-a11y.directive';
import { idToControl } from '../../../shared/format/id';

/** Nome de campo do contrato → como a tela chama a mesma coisa. */
const PAYLOAD_LABELS: Record<string, string> = {
  quantity: 'quantidade',
  unitPrice: 'preço unitário',
  fees: 'taxas',
  operationDate: 'data',
  paymentDate: 'data do pagamento',
  notes: 'observação',
  cashAccountId: 'conta do dinheiro',
};

/**
 * Correção de uma operação já registrada — ESCOPO ESTREITO, o mesmo da API.
 *
 * Editável é o que é erro de anotação sobre um fato que aconteceu uma vez:
 * quantidade, preço, taxas, data, observação, e a conta de caixa envolvida.
 *
 * ATIVO, CORRETORA E TIPO NÃO SÃO OFERECIDOS, e a tela diz por quê em vez de
 * apenas omitir. Custódia e preço médio são calculados POR PAR (ativo,
 * corretora): mover a linha de par reescreveria dois ledgers de uma vez. A
 * API recusa esses campos com 400 e a razão escrita; oferecê-los aqui seria
 * transformar regra conhecida em erro de runtime, que é a mesma disciplina da
 * rota de compra no cartão.
 *
 * O CORPO É MONTADO POR DIFERENÇA (`buildUpdatePayload`), nunca com tudo o
 * que o formulário tem na mão: neste contrato `null` limpa o campo e ausente
 * é "não mexe", então enviar um `select` de conta vazio apagaria a
 * transferência vinculada de quem só quis corrigir a quantidade.
 *
 * A conta vinculada que não estiver na lista de ativas (arquivada depois do
 * lançamento) ganha uma opção própria no `select`. Sem ela, o campo abriria
 * vazio, o corpo sairia com `cashAccountId: null` e a ponte com o caixa
 * morreria por causa de um item faltando num seletor.
 */
@Component({
  selector: 'app-operation-edit',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ControlA11yDirective,
    FormA11yDirective,
    ReactiveFormsModule,
    ModalComponent,
    ButtonDirective,
    DecimalMaskDirective,
  ],
  templateUrl: './operation-edit.component.html',
  styleUrl: './operation-edit.component.scss',
})
export class OperationEditComponent implements OnInit {
  readonly operation = input.required<Operation>();
  /** Nomes já resolvidos pela lista — a operação só traz os ids. */
  readonly ticker = input('');
  readonly custodian = input('');

  readonly saved = output<UpdateOperationResult>();
  readonly dismiss = output<void>();

  private readonly builder = inject(FormBuilder);
  private readonly service = inject(OperationsService);
  protected readonly accounts = inject(AccountsService);

  protected readonly form = this.builder.nonNullable.group({
    quantity: [''],
    unitPrice: [''],
    fees: [''],
    operationDate: [''],
    paymentDate: [''],
    notes: [''],
    cashAccountId: [''],
  });

  protected readonly saving = signal(false);
  protected readonly error = signal('');

  protected readonly trade = computed(() => isTrade(this.operation()));
  protected readonly provento = computed(() => isProvento(this.operation().type));
  protected readonly movesCash = computed(() => movesCash(this.operation().type));
  protected readonly typeLabel = computed(() => OPERATION_TYPE_LABELS[this.operation().type]);

  /** O rótulo da data vem da MESMA tabela que a tela de registrar usa. */
  private readonly dateSpecs = computed(() => OPERATION_DATES[this.operation().type]);
  protected readonly dateSpec = computed(() => this.dateSpecs()[0]);
  protected readonly paymentSpec = computed(
    () => this.dateSpecs().find((spec) => spec.name === 'paymentDate') ?? null,
  );

  /**
   * `toSignal` sobre `valueChanges`, e NUNCA `computed` sobre o controle:
   * `FormControl` não é signal, e um `computed` que lê `.value` congela no
   * estado inicial. Foi assim que o cartão de crédito ficou inalcançável em
   * Ajustes — bloco de template existindo com condição eternamente falsa.
   */
  private readonly formValue = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  /** "debita" numa compra; "credita" numa venda e num provento. */
  protected readonly cashVerb = computed(() =>
    this.operation().type === 'BUY' ? 'debita' : 'credita',
  );

  /**
   * A conta vinculada hoje, quando ela não está entre as ativas: arquivada
   * depois do lançamento, ou de outro recorte ainda não carregado. Ela
   * PRECISA aparecer no seletor — ver o docblock da classe.
   */
  protected readonly detachedAccount = computed(() => {
    const current = linkedAccountId(this.operation());
    if (!current) return null;
    if (this.accounts.active().some((account) => account.id === current)) return null;
    const known = this.accounts.accounts().find((account) => account.id === current);
    return { id: current, name: known?.name ?? 'Conta vinculada (arquivada ou indisponível)' };
  });

  /** O que sairia no corpo agora — a tela usa para dizer o que vai mudar. */
  protected readonly payload = computed(() =>
    buildUpdatePayload(this.operation(), {
      quantity: this.formValue().quantity ?? '',
      unitPrice: this.formValue().unitPrice ?? '',
      fees: this.formValue().fees ?? '',
      operationDate: this.formValue().operationDate ?? '',
      paymentDate: this.formValue().paymentDate ?? '',
      notes: this.formValue().notes ?? '',
      cashAccountId: this.formValue().cashAccountId ?? '',
    }),
  );

  /** Nomes de campo do contrato, para a regra de desvinculação e os testes. */
  protected readonly changedKeys = computed(() => Object.keys(this.payload()));
  protected readonly changedFields = computed(() =>
    this.changedKeys().map((key) => PAYLOAD_LABELS[key] ?? key),
  );
  protected readonly untouched = computed(() => this.changedKeys().length === 0);

  /**
   * O aviso que só cabe ANTES de salvar: mexer numa linha importada a tira do
   * lote, e o desfazer da importação deixa de removê-la. Depois de salvo, o
   * `detachedFromImportBatch` da resposta confirma que aconteceu.
   */
  protected readonly willDetach = computed(
    () => !!this.operation().importBatchId && this.changedKeys().some((key) => key !== 'notes'),
  );

  /**
   * O preenchimento vive no `ngOnInit`, e não no construtor: `input.required`
   * ainda não tem valor lá, e o compilador recusa a leitura (NG8118).
   */
  ngOnInit(): void {
    this.accounts.ensureLoaded();
    const operation = this.operation();
    this.form.setValue({
      quantity: toDisplayDecimal(operation.quantity),
      unitPrice: toDisplayDecimal(operation.unitPrice),
      fees: toDisplayDecimal(operation.fees),
      operationDate: operation.operationDate.slice(0, 10),
      paymentDate: linkedPaymentDate(operation),
      notes: operation.notes ?? '',
      cashAccountId: idToControl(linkedAccountId(operation)),
    });
  }

  protected submit(): void {
    if (this.saving()) return;
    const payload = this.payload();
    if (Object.keys(payload).length === 0) {
      // Corpo vazio não é erro no contrato, mas é chamada à toa: a API
      // hiberna no free tier, e esperar 50 segundos para não mudar nada é o
      // pior jeito de descobrir que não se mudou nada.
      this.error.set('Nada mudou nesta operação. Altere algum campo ou cancele.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.service.update(this.operation().id, payload).subscribe({
      next: (result) => {
        this.saving.set(false);
        this.saved.emit(result);
      },
      error: (failure: unknown) => {
        this.saving.set(false);
        this.error.set(describeOperationUpdateError(failure));
      },
    });
  }
}
