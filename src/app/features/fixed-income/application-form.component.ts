import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  output,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { parseApiError } from '../../core/http/api-errors';
import {
  CreateApplicationPayload,
  IndexType,
  PaperType,
  RateMode,
} from '../../core/models/fixed-income.models';
import { CustodiansService } from '../../core/services/custodians.service';
import { FieldErrorsComponent } from '../../shared/components/field-errors.component';
import { ModalComponent } from '../../shared/components/modal.component';
import { decimalValidator, toApiDecimal } from '../../shared/format/decimal-input';
import { FixedIncomeService } from './services/fixed-income.service';
import { ButtonDirective } from '../../shared/directives/button.directive';
import { TermComponent } from '../../shared/components/term.component';
import { DecimalMaskDirective } from '../../shared/directives/decimal-mask.directive';
import { formatRate } from './utils/tax-notes';
import { ControlA11yDirective } from '../../shared/a11y/control-a11y.directive';
import { FormA11yDirective } from '../../shared/a11y/form-a11y.directive';
import { idToControl, requireId } from '../../shared/format/id';

const PAPER_TYPES: ReadonlyArray<{ value: PaperType; label: string }> = [
  { value: 'CDB', label: 'CDB — Certificado de Depósito Bancário' },
  { value: 'LCI', label: 'LCI — Letra de Crédito Imobiliário (isenta de IR)' },
  { value: 'LCA', label: 'LCA — Letra de Crédito do Agronegócio (isenta de IR)' },
];

const INDEX_TYPES: ReadonlyArray<{ value: IndexType; label: string }> = [
  { value: 'CDI', label: 'CDI' },
  { value: 'IPCA', label: 'IPCA' },
  { value: 'PREFIXADO', label: 'Prefixado' },
];

/** Nada escolhido ainda. Não é um terceiro modo: é a ausência de escolha. */
type RateModeChoice = RateMode | '';

/**
 * Cadastro de aplicação. Não existe edição na API — uma aplicação é criada,
 * eventualmente resgatada, e só pode ser excluída enquanto está ativa. A tela
 * diz isso aqui e na listagem, que são os dois lugares onde alguém procuraria
 * um botão de editar.
 *
 * ---
 * OS DOIS MODOS DE TAXA, E POR QUE A ESCOLHA VEM ANTES DO NÚMERO
 *
 * Um papel de CDI pode ser contratado de duas formas, e os dois números se
 * escrevem parecido e significam coisas MIL VEZES diferentes: `115` como
 * percentual do CDI é um CDB comum; `115` como taxa efetiva é 115% ao ano.
 * Esse erro já aconteceu de verdade neste app — um campo único de "taxa
 * contratada" aceitou 115 e o rendimento saiu como 115% a.a.
 *
 * A defesa NÃO é um aviso pedindo cuidado: um campo que aceita os dois
 * significados continua aceitando o errado. A defesa é estrutural, em três
 * camadas:
 *
 * 1. **A escolha do modo não tem default.** Nenhum campo de taxa aparece
 *    antes de a pessoa dizer COMO contratou. Um modo pré-selecionado
 *    devolveria exatamente o campo ambíguo de antes, só que com rótulo novo —
 *    e quem não lê o rótulo digita no que estiver aberto.
 * 2. **Um campo por vez, e o outro fica DESABILITADO** (não `[hidden]`):
 *    controle desabilitado sai da validação e sai do `value`, então o número
 *    do modo abandonado não tem como viajar no payload. Trocar de modo LIMPA
 *    o campo que sai — o mesmo cuidado do "Parcelar" que se desliga ao trocar
 *    compra por estorno.
 * 3. **O eco embaixo do campo repete o que foi digitado por extenso**
 *    ("115% do CDI" ou "115% ao ano"), no momento da digitação. É onde o erro
 *    fica visível antes de salvar.
 *
 * `INDEXED` só existe para CDI: a API recusa IPCA com 400 e a razão escrita
 * (defasagem de publicação e pro-rata próprios). A tela não deixa o caminho
 * ser alcançado, então esse 400 não chega ao usuário — mesma disciplina da
 * rota de compra no cartão.
 *
 * Os sinais de estado saem de `toSignal(valueChanges)`, NUNCA de `computed`
 * sobre `FormControl`: `computed` lendo `.value` congela no estado inicial, e
 * foi assim que Ajustes › Contas ficou sem revelar os campos do cartão.
 */
@Component({
  selector: 'app-application-form',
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
  templateUrl: './application-form.component.html',
  styleUrl: './application-form.component.scss',
})
export class ApplicationFormComponent {
  readonly saved = output<void>();
  readonly dismissed = output<void>();

  private readonly builder = inject(FormBuilder);
  private readonly service = inject(FixedIncomeService);
  protected readonly custodians = inject(CustodiansService);

  protected readonly paperTypes = PAPER_TYPES;
  protected readonly indexTypes = INDEX_TYPES;

  protected readonly form = this.builder.nonNullable.group({
    paperType: ['CDB' as PaperType, [Validators.required]],
    custodianId: ['', [Validators.required]],
    principal: ['', [Validators.required, decimalValidator]],
    applicationDate: [today(), [Validators.required]],
    indexType: ['CDI' as IndexType, [Validators.required]],
    // Sem default: a escolha do modo é a primeira coisa a acontecer.
    rateMode: ['' as RateModeChoice, [Validators.required]],
    contractedRate: ['', [Validators.required, decimalValidator]],
    indexPercentage: ['', [Validators.required, decimalValidator]],
  });

  protected readonly custodianForm = this.builder.nonNullable.group({
    name: ['', [Validators.required]],
  });

  protected readonly saving = signal(false);
  protected readonly error = signal(parseApiError(null));
  protected readonly quickCustodian = signal(false);
  protected readonly custodianError = signal('');

  private readonly indexType = toSignal(this.form.controls.indexType.valueChanges, {
    initialValue: this.form.controls.indexType.value,
  });
  private readonly rateMode = toSignal(this.form.controls.rateMode.valueChanges, {
    initialValue: this.form.controls.rateMode.value,
  });
  private readonly contractedRate = toSignal(this.form.controls.contractedRate.valueChanges, {
    initialValue: this.form.controls.contractedRate.value,
  });
  private readonly indexPercentage = toSignal(this.form.controls.indexPercentage.valueChanges, {
    initialValue: this.form.controls.indexPercentage.value,
  });

  /** Papel prefixado não tem indexador a resolver; IPCA a API não apura. */
  protected readonly indexedAvailable = computed(() => this.indexType() === 'CDI');

  /** Por que o modo indexado não está sendo oferecido, quando não está. */
  protected readonly indexedUnavailableReason = computed(() =>
    this.indexType() === 'PREFIXADO'
      ? 'Papel prefixado não tem indexador a resolver: a taxa combinada já é a taxa efetiva.'
      : 'O sistema ainda não apura IPCA pela série real — ele tem defasagem de publicação e ' +
        'regra de pro-rata próprias. Para papel de IPCA, informe a taxa efetiva que a corretora ' +
        'estimou.',
  );

  protected readonly mode = computed<RateModeChoice>(() =>
    this.indexedAvailable() ? this.rateMode() : 'RESOLVED',
  );

  /**
   * O eco por extenso do que foi digitado, no modo escolhido.
   *
   * O campo guarda texto pt-BR mascarado (`"13,65"`), e `formatRate` fala a
   * escala da API — sem `toApiDecimal` no meio, `Number("13,65")` é `NaN` e o
   * eco saía sem o `%`, virando "13,65 ao ano". Um eco que não se lê como
   * percentual não denuncia percentual trocado.
   */
  protected readonly resolvedEcho = computed(() => echo(this.contractedRate(), 'ao ano'));
  protected readonly indexedEcho = computed(() => echo(this.indexPercentage(), 'do CDI'));

  /** Estado anterior de `indexedAvailable`, para reagir só à travessia. */
  private previousIndexedAvailable = true;

  constructor() {
    this.custodians.ensureLoaded();

    // Um campo de taxa habilitado por vez, e SÓ o do modo escolhido. O
    // desabilitado sai da validação e do `value` — é o que impede o número do
    // modo abandonado de viajar no payload.
    effect(() => {
      const mode = this.mode();
      this.toggle('contractedRate', mode === 'RESOLVED');
      this.toggle('indexPercentage', mode === 'INDEXED');
    });

    // Atravessar a fronteira do indexador REFAZ a escolha do modo: indo para
    // IPCA/prefixado só existe um modo possível, e voltando para CDI a
    // escolha volta a ser da pessoa. Deixar `RESOLVED` selecionado na volta
    // reintroduziria pela porta dos fundos o default que esta tela não tem.
    effect(() => {
      const available = this.indexedAvailable();
      if (available === this.previousIndexedAvailable) return;
      this.previousIndexedAvailable = available;
      this.form.controls.rateMode.setValue(available ? '' : 'RESOLVED');
    });
  }

  /**
   * Habilita ou desabilita um campo de taxa, LIMPANDO o que ele tinha ao sair.
   *
   * A limpeza não é higiene: 115 escrito como percentual do CDI e 115 escrito
   * como taxa efetiva são o mesmo texto com significados mil vezes distantes,
   * e herdar o número de um modo no outro é exatamente o erro que a tela
   * existe para impedir.
   */
  private toggle(field: 'contractedRate' | 'indexPercentage', enabled: boolean): void {
    const control = this.form.controls[field];
    if (enabled === control.enabled) return;
    if (enabled) {
      control.enable({ emitEvent: false });
    } else {
      control.setValue('');
      control.markAsUntouched();
      control.disable({ emitEvent: false });
    }
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    this.error.set(parseApiError(null));
    if (this.form.invalid || this.saving()) return;

    const value = this.form.getRawValue();
    const mode = this.mode();
    if (mode === '') return;

    // O payload é montado POR MODO, e é a segunda barreira: mesmo que um
    // controle escapasse habilitado, só o campo do modo escolhido tem por
    // onde sair daqui.
    const payload: CreateApplicationPayload =
      mode === 'INDEXED'
        ? {
            custodianId: requireId(value.custodianId),
            paperType: value.paperType,
            indexType: 'CDI',
            rateMode: 'INDEXED',
            indexPercentage: toApiDecimal(value.indexPercentage),
            principal: toApiDecimal(value.principal),
            applicationDate: value.applicationDate,
          }
        : {
            custodianId: requireId(value.custodianId),
            paperType: value.paperType,
            indexType: value.indexType,
            rateMode: 'RESOLVED',
            contractedRate: toApiDecimal(value.contractedRate),
            principal: toApiDecimal(value.principal),
            applicationDate: value.applicationDate,
          };

    this.saving.set(true);
    this.service.create(payload).subscribe({
      next: () => {
        this.saving.set(false);
        this.saved.emit();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(
          parseApiError(error, [
            'custodianId',
            'paperType',
            'indexType',
            'rateMode',
            'contractedRate',
            'indexPercentage',
            'principal',
            'applicationDate',
          ]),
        );
      },
    });
  }

  protected createCustodian(): void {
    if (this.custodianForm.invalid) return;
    this.custodianError.set('');
    this.custodians.create(this.custodianForm.getRawValue().name).subscribe({
      next: (created) => {
        this.form.controls.custodianId.setValue(idToControl(created.id));
        this.custodianForm.reset({ name: '' });
        this.quickCustodian.set(false);
      },
      error: () => this.custodianError.set('Não foi possível cadastrar a corretora.'),
    });
  }
}

/** `"13,65"` + `"ao ano"` → `"13,65% ao ano"`. Vazio enquanto não há número. */
function echo(typed: string, unit: string): string {
  const rate = formatRate(toApiDecimal(typed).trim() || null);
  return rate === '—' ? '' : `${rate} ${unit}`;
}

/** Data de hoje em `YYYY-MM-DD`, no fuso local. */
export function today(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
