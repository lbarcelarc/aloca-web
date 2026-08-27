import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CreateOperationPayload, OperationType } from '../../../core/models/portfolio.models';
import { parseApiError } from '../../../core/http/api-errors';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { ModalComponent } from '../../../shared/components/modal.component';
import { ASSET_CLASSES } from '../../../shared/format/asset-class';
import { AssetsService } from '../../../core/services/assets.service';
import { CustodiansService } from '../../../core/services/custodians.service';
import { AccountsService } from '../../../core/services/accounts.service';
import { OperationsService } from '../services/operations.service';
import { describeOperationError } from '../utils/operation-errors';
import { decimalValidator, toApiDecimal } from '../../../shared/format/decimal-input';
import {
  OPERATION_FIELDS,
  OPERATION_TYPES,
  OPERATION_TYPE_HINTS,
  OperationFieldSpec,
} from './operation-fields';
import { TermComponent } from '../../../shared/components/term.component';
import { DecimalMaskDirective } from '../../../shared/directives/decimal-mask.directive';
import { ControlA11yDirective } from '../../../shared/a11y/control-a11y.directive';
import { FormA11yDirective } from '../../../shared/a11y/form-a11y.directive';
import { idToControl, requireId, toId } from '../../../shared/format/id';

@Component({
  selector: 'app-operation-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ControlA11yDirective,
    FormA11yDirective,
    DecimalMaskDirective,
    TermComponent,
    ReactiveFormsModule,
    RouterLink,
    ModalComponent,
    FieldErrorsComponent,
    ButtonDirective,
  ],
  templateUrl: './operation-form.component.html',
  styleUrl: './operation-form.component.scss',
})
export class OperationFormComponent {
  private readonly builder = inject(FormBuilder);
  private readonly operations = inject(OperationsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly assets = inject(AssetsService);
  protected readonly custodians = inject(CustodiansService);
  protected readonly accounts = inject(AccountsService);
  protected readonly types = OPERATION_TYPES;
  protected readonly assetClasses = ASSET_CLASSES;

  protected readonly form = this.builder.nonNullable.group({
    type: ['BUY' as OperationType, [Validators.required]],
    assetId: ['', [Validators.required]],
    custodianId: ['', [Validators.required]],
    operationDate: ['', [Validators.required]],
    /**
     * Conta de caixa envolvida. OPCIONAL, sempre — é o que permite a quem usa
     * só a carteira seguir registrando operação sem cadastrar conta nenhuma.
     */
    cashAccountId: [''],
    notes: [''],
  });

  /**
   * OS CONTROLES QUE EXISTEM EM TODO TIPO — derivados do próprio grupo, nunca
   * escritos à mão.
   *
   * `syncFields` REMOVE todo controle que não seja base nem campo do tipo
   * escolhido, e a lista de base era uma constante literal ao lado do laço.
   * `cashAccountId` não estava nela: o campo renderizava, aceitava a escolha
   * e o controle era removido no construtor, antes de qualquer interação.
   * `formControlName` passava a não achar controle nenhum (o `<select>` fica
   * sem as classes `ng-*`, foi assim que apareceu), `getRawValue()` não
   * trazia a chave, e TODA operação registrada pela tela nascia sem ponte com
   * o caixa — sem erro, sem 400, sem nada na tela.
   *
   * Derivar do grupo é o conserto de FORMA: o defeito não era o campo que
   * faltava na lista, era existirem duas fontes de verdade para "quais
   * controles a operação tem". Controle novo no grupo entra aqui sozinho.
   *
   * A leitura acontece no inicializador de campo, que roda ANTES do
   * `syncFields()` do construtor — ou seja, com o grupo ainda intacto.
   */
  private readonly controlesBase = new Set(Object.keys(this.form.controls));

  protected readonly custodianForm = this.builder.nonNullable.group({
    name: ['', [Validators.required]],
  });

  protected readonly assetForm = this.builder.nonNullable.group({
    ticker: ['', [Validators.required]],
    name: ['', [Validators.required]],
    class: ['ACAO', [Validators.required]],
    currency: ['BRL', [Validators.required]],
  });

  private readonly typeSignal = signal<OperationType>('BUY');

  /**
   * Só compra e venda movimentam caixa. Dividendo e JCP respondem 400: provento
   * é dinheiro NOVO entrando, não o mesmo dinheiro mudando de lugar, e como
   * representá-lo é decisão de outra rodada. Desdobramento e bonificação não
   * envolvem dinheiro nenhum.
   */
  protected readonly movesCash = computed(
    () => this.typeSignal() === 'BUY' || this.typeSignal() === 'SELL',
  );

  /** "debita" numa compra, "credita" numa venda — a conta é destino lá. */
  protected readonly cashVerb = computed(() =>
    this.typeSignal() === 'SELL' ? 'credita' : 'debita',
  );
  protected readonly fields = computed(() => OPERATION_FIELDS[this.typeSignal()]);
  protected readonly typeHint = computed(() => OPERATION_TYPE_HINTS[this.typeSignal()] ?? '');

  protected readonly saving = signal(false);
  protected readonly submitError = signal('');
  protected readonly apiError = signal(parseApiError(null));
  protected readonly quickCustodian = signal(false);
  protected readonly quickAsset = signal(false);

  constructor() {
    this.assets.list().subscribe({ error: () => undefined });
    this.custodians.list().subscribe({ error: () => undefined });
    this.accounts.ensureLoaded();

    // Pré-preenchimento vindo da tela de posições ("vender" numa linha).
    const params = this.route.snapshot.queryParamMap;
    this.form.patchValue({
      type: (params.get('type') as OperationType) ?? 'BUY',
      assetId: params.get('assetId') ?? '',
      custodianId: params.get('custodianId') ?? '',
      operationDate: new Date().toISOString().slice(0, 10),
    });
    this.syncFields();
  }

  protected control(name: string): FormControl | null {
    return this.form.get(name) as FormControl | null;
  }

  protected messageFor(field: OperationFieldSpec): string {
    const errors = this.control(field.name)?.errors ?? {};
    if (errors['required']) return 'Campo obrigatório.';
    if (errors['decimal']) return 'Use apenas números, com vírgula ou ponto decimal.';
    return 'Valor inválido.';
  }

  /**
   * Reconstrói os controles específicos do tipo escolhido. Campos que não
   * pertencem ao tipo saem do formulário — assim não validam invisivelmente
   * nem entram no payload.
   */
  protected syncFields(): void {
    const type = this.form.controls.type.value;
    this.typeSignal.set(type);

    // Trocar para um tipo que não move caixa limpa a conta escolhida: mandá-la
    // assim mesmo faria a API recusar com 400 um campo que a tela já escondeu.
    if (type !== 'BUY' && type !== 'SELL') {
      this.form.controls.cashAccountId.setValue('');
    }

    const permitidos = new Set(OPERATION_FIELDS[type].map((field) => field.name));
    for (const name of Object.keys(this.form.controls)) {
      if (!this.controlesBase.has(name) && !permitidos.has(name as OperationFieldSpec['name'])) {
        this.form.removeControl(name as never);
      }
    }

    for (const field of OPERATION_FIELDS[type]) {
      if (this.form.get(field.name)) continue;
      const validators = field.required
        ? [Validators.required, decimalValidator]
        : [decimalValidator];
      const control = this.builder.nonNullable.control('', validators);
      this.form.addControl(field.name as never, control as never);
      // Campo recém-adicionado não pode nascer marcado como tocado: trocar o
      // tipo mostraria "campo obrigatório" antes de o usuário chegar nele.
      control.markAsUntouched();
      control.markAsPristine();
    }
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    this.submitError.set('');
    this.apiError.set(parseApiError(null));
    if (this.form.invalid || this.saving()) return;

    this.saving.set(true);
    this.operations.create(this.buildPayload()).subscribe({
      next: () => {
        this.saving.set(false);
        void this.router.navigate(['/investimentos']);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const asset = this.assets
          .assets()
          .find((a) => a.id === toId(this.form.controls.assetId.value));
        const custodian = this.custodians
          .custodians()
          .find((c) => c.id === toId(this.form.controls.custodianId.value));
        this.submitError.set(
          describeOperationError(error, {
            ticker: asset?.ticker,
            custodian: custodian?.name,
          }),
        );
        // Só os erros por campo entram aqui: o que não casa com um campo já
        // está resumido em `submitError` (que cai na mensagem da API quando
        // não sabe traduzir). Sem isso, a recusa aparece duas vezes — a versão
        // explicada e a crua logo abaixo.
        const { fields } = parseApiError(error, this.payloadFieldNames());
        this.apiError.set({ fields, general: [] });
      },
    });
  }

  /** Só os campos ativos entram no payload. */
  private buildPayload(): CreateOperationPayload {
    const base = this.form.getRawValue() as Record<string, string>;
    const payload: CreateOperationPayload = {
      type: base['type'] as OperationType,
      // Os controles guardam texto (é o que `<select>` devolve); a API exige
      // inteiro. A conversão é aqui, na borda de escrita.
      assetId: requireId(base['assetId']),
      custodianId: requireId(base['custodianId']),
      operationDate: base['operationDate'],
    };
    if (base['notes']?.trim()) payload.notes = base['notes'].trim();
    if (this.movesCash() && base['cashAccountId']) {
      payload.cashAccountId = requireId(base['cashAccountId']);
    }

    for (const field of OPERATION_FIELDS[this.typeSignal()]) {
      const raw = (base[field.name] ?? '').trim();
      if (!raw) continue;
      if (field.kind === 'ratio') {
        // Único par numérico do contrato; o resto vai como string.
        (payload[field.name] as unknown) = Number(toApiDecimal(raw));
      } else {
        (payload[field.name] as unknown) = toApiDecimal(raw);
      }
    }
    return payload;
  }

  private payloadFieldNames(): string[] {
    return [
      'assetId',
      'custodianId',
      'operationDate',
      'cashAccountId',
      ...OPERATION_FIELDS[this.typeSignal()].map((field) => field.name),
    ];
  }

  protected createCustodian(): void {
    if (this.custodianForm.invalid) return;
    this.custodians.create(this.custodianForm.getRawValue().name).subscribe({
      next: (created) => {
        this.form.controls.custodianId.setValue(idToControl(created.id));
        this.custodianForm.reset({ name: '' });
        this.quickCustodian.set(false);
      },
      error: () => this.submitError.set('Não foi possível cadastrar a corretora.'),
    });
  }

  protected createAsset(): void {
    if (this.assetForm.invalid) return;
    const value = this.assetForm.getRawValue();
    this.assets
      .create({
        ticker: value.ticker,
        name: value.name,
        class: value.class as 'ACAO' | 'BDR' | 'CRIPTO',
        currency: value.currency,
      })
      .subscribe({
        next: (created) => {
          this.form.controls.assetId.setValue(idToControl(created.id));
          this.assetForm.reset({ ticker: '', name: '', class: 'ACAO', currency: 'BRL' });
          this.quickAsset.set(false);
        },
        error: () => this.submitError.set('Não foi possível cadastrar o ativo.'),
      });
  }
}
