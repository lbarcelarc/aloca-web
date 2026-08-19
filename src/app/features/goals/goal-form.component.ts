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
import { Observable } from 'rxjs';
import { parseApiError } from '../../core/http/api-errors';
import {
  CreateGoalPayload,
  Goal,
  GoalSourceType,
  UpdateGoalPayload,
} from '../../core/models/goal.models';
import { AssetClass } from '../../core/models/portfolio.models';
import { CustodiansService } from '../../core/services/custodians.service';
import { WalletsService } from '../../core/services/wallets.service';
import { FieldErrorsComponent } from '../../shared/components/field-errors.component';
import { ModalComponent } from '../../shared/components/modal.component';
import { decimalValidator, toApiDecimal } from '../../shared/format/decimal-input';
import { GoalsService } from '../../core/services/goals.service';
import { sourceLabel } from './utils/goal-progress';
import { ButtonDirective } from '../../shared/directives/button.directive';
import { BadgeDirective } from '../../shared/directives/badge.directive';

interface SourceOption {
  value: GoalSourceType;
  label: string;
  description: string;
  recommended?: boolean;
}

/**
 * A ordem não é alfabética nem a do enum: carteira vem primeiro porque é a
 * única fonte com saldo exclusivo, e a explicação de patrimônio total traz o
 * exemplo numérico do problema que ela resolve. Dizer "não há earmarking" não
 * comunica nada a quem não conhece o modelo.
 */
const SOURCE_OPTIONS: readonly SourceOption[] = [
  {
    value: 'CARTEIRA',
    label: 'Uma carteira',
    description:
      'Conta só o que está na carteira escolhida. Duas metas em carteiras diferentes nunca disputam o mesmo dinheiro.',
    recommended: true,
  },
  {
    value: 'PATRIMONIO_TOTAL',
    label: 'Patrimônio total',
    description:
      'Conta tudo que você tem. Duas metas nesta fonte contam o MESMO dinheiro: com R$ 30 mil de patrimônio, uma meta de R$ 20 mil e outra de R$ 10 mil aparecem ambas cumpridas pelo mesmo saldo.',
  },
  {
    value: 'CLASSE_ATIVO',
    label: 'Uma classe de ativo',
    description: 'Conta o que você tem naquela classe, em todas as corretoras.',
  },
  {
    value: 'CUSTODIANTE',
    label: 'Um custodiante',
    description: 'Conta o que está guardado naquela corretora, de qualquer classe.',
  },
  {
    value: 'MANUAL',
    label: 'Valor manual',
    description:
      'Para dinheiro que não está no sistema (poupança, imóvel). Você atualiza o valor à mão.',
  },
];

const ASSET_CLASSES: ReadonlyArray<{ value: AssetClass; label: string }> = [
  { value: 'ACAO', label: 'Ações' },
  { value: 'BDR', label: 'BDRs' },
  { value: 'CRIPTO', label: 'Cripto' },
  { value: 'RENDA_FIXA', label: 'Renda fixa' },
];

@Component({
  selector: 'app-goal-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    ModalComponent,
    FieldErrorsComponent,
    ButtonDirective,
    BadgeDirective,
  ],
  templateUrl: './goal-form.component.html',
  styleUrl: './goal-form.component.scss',
})
export class GoalFormComponent implements OnInit {
  /** Meta em edição; `null` cria. */
  readonly editing = input<Goal | null>(null);

  readonly saved = output<void>();
  readonly dismissed = output<void>();

  private readonly builder = inject(FormBuilder);
  private readonly service = inject(GoalsService);
  protected readonly wallets = inject(WalletsService);
  protected readonly custodians = inject(CustodiansService);

  protected readonly sourceOptions = SOURCE_OPTIONS;
  protected readonly assetClasses = ASSET_CLASSES;
  protected readonly sourceOf = (goal: Goal) => sourceLabel(goal.source);

  protected readonly form = this.builder.nonNullable.group({
    name: ['', [Validators.required]],
    targetAmount: ['', [Validators.required, decimalValidator]],
    targetDate: [''],
    sourceWalletId: [''],
    sourceAssetClass: [''],
    sourceCustodianId: [''],
    manualAmount: ['', [decimalValidator]],
  });

  protected readonly sourceType = signal<GoalSourceType>('CARTEIRA');
  protected readonly saving = signal(false);
  protected readonly error = signal(parseApiError(null));

  /** Mensagem do campo dependente da fonte, vazia quando está tudo certo. */
  protected readonly missingSourceField = computed(() => {
    const value = this.form.getRawValue();
    switch (this.sourceType()) {
      case 'CARTEIRA':
        return value.sourceWalletId ? '' : 'Escolha a carteira que alimenta esta meta.';
      case 'CLASSE_ATIVO':
        return value.sourceAssetClass ? '' : 'Escolha a classe de ativo.';
      case 'CUSTODIANTE':
        return value.sourceCustodianId ? '' : 'Escolha o custodiante.';
      case 'MANUAL':
        return value.manualAmount ? '' : 'Informe o valor acumulado hoje.';
      default:
        return '';
    }
  });

  private readonly touchedSource = signal(false);

  ngOnInit(): void {
    const goal = this.editing();
    // Só o formulário de criação precisa das listas; a edição mostra a fonte
    // já resolvida pela API, sem cruzar ids.
    if (!goal) {
      this.wallets.ensureLoaded();
      this.custodians.ensureLoaded();
      return;
    }

    this.form.patchValue({
      name: goal.name,
      targetAmount: goal.targetAmount,
      targetDate: goal.targetDate ?? '',
      manualAmount: goal.source.type === 'MANUAL' ? goal.progress.currentAmount : '',
    });
  }

  protected pickSource(type: GoalSourceType): void {
    this.sourceType.set(type);
    this.touchedSource.set(true);
    // Campos das outras fontes saem do payload: a API recusa campo que não
    // pertence ao tipo escolhido ("sourceWalletId não se aplica a …").
    this.form.patchValue({
      sourceWalletId: '',
      sourceAssetClass: '',
      sourceCustodianId: '',
      manualAmount: '',
    });
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    this.touchedSource.set(true);
    this.error.set(parseApiError(null));
    if (this.form.invalid || this.saving()) return;
    if (!this.editing() && this.missingSourceField()) return;

    this.saving.set(true);
    this.request().subscribe({
      next: () => {
        this.saving.set(false);
        this.saved.emit();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(
          parseApiError(error, [
            'name',
            'targetAmount',
            'targetDate',
            'sourceType',
            'sourceWalletId',
            'sourceAssetClass',
            'sourceCustodianId',
            'manualAmount',
          ]),
        );
      },
    });
  }

  private request(): Observable<Goal> {
    const value = this.form.getRawValue();
    const goal = this.editing();

    if (goal) {
      const payload: UpdateGoalPayload = {
        name: value.name,
        targetAmount: toApiDecimal(value.targetAmount),
        // String vazia remove o prazo: a API aceita null explicitamente.
        targetDate: value.targetDate ? value.targetDate : null,
      };
      if (goal.source.type === 'MANUAL' && value.manualAmount) {
        payload.manualAmount = toApiDecimal(value.manualAmount);
      }
      return this.service.update(goal.id, payload);
    }

    const payload: CreateGoalPayload = {
      name: value.name,
      targetAmount: toApiDecimal(value.targetAmount),
      sourceType: this.sourceType(),
    };
    if (value.targetDate) payload.targetDate = value.targetDate;
    switch (this.sourceType()) {
      case 'CARTEIRA':
        payload.sourceWalletId = value.sourceWalletId;
        break;
      case 'CLASSE_ATIVO':
        payload.sourceAssetClass = value.sourceAssetClass as AssetClass;
        break;
      case 'CUSTODIANTE':
        payload.sourceCustodianId = value.sourceCustodianId;
        break;
      case 'MANUAL':
        payload.manualAmount = toApiDecimal(value.manualAmount);
        break;
      default:
        break;
    }
    return this.service.create(payload);
  }
}
