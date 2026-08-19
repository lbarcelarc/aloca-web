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
  imports: [ReactiveFormsModule, ModalComponent, FieldErrorsComponent],
  template: `
    <app-modal [title]="editing() ? 'Editar meta' : 'Nova meta'" (dismiss)="dismissed.emit()">
      <form [formGroup]="form" (ngSubmit)="submit()">
        @if (error().general.length) {
          <div class="form-error" role="alert">
            @for (message of error().general; track message) {
              <p>{{ message }}</p>
            }
          </div>
        }

        <div class="field">
          <label for="goal-name">Nome</label>
          <input id="goal-name" type="text" formControlName="name" />
          @if (form.controls.name.touched && form.controls.name.invalid) {
            <app-field-errors [messages]="['Informe o nome da meta.']" />
          }
          <app-field-errors [messages]="error().fields['name'] ?? []" />
        </div>

        <div class="field">
          <label for="goal-target">Valor-alvo</label>
          <input id="goal-target" type="text" inputmode="decimal" formControlName="targetAmount" />
          @if (form.controls.targetAmount.touched && form.controls.targetAmount.errors; as errors) {
            <app-field-errors
              [messages]="[
                errors['required']
                  ? 'Informe o valor-alvo.'
                  : 'Use apenas números, com vírgula ou ponto decimal.',
              ]"
            />
          }
          <app-field-errors [messages]="error().fields['targetAmount'] ?? []" />
        </div>

        <div class="field">
          <label for="goal-date">Data-alvo <span class="muted">(opcional)</span></label>
          <input id="goal-date" type="date" formControlName="targetDate" />
          <span class="hint">
            Com prazo, a tela mostra quanto seria preciso aportar por mês. Sem prazo, a meta só
            acompanha o progresso.
          </span>
          <app-field-errors [messages]="error().fields['targetDate'] ?? []" />
        </div>

        @if (editing(); as goal) {
          <!-- A fonte é imutável na API: PATCH com sourceType é recusado. -->
          <div class="source-locked">
            <strong>Fonte:</strong> {{ sourceOf(goal) }}
            <span class="hint">
              A fonte não pode ser alterada — ela define o significado do progresso, inclusive de
              meta já atingida. Para mudá-la, crie outra meta.
            </span>
          </div>

          @if (goal.source.type === 'MANUAL') {
            <div class="field">
              <label for="goal-manual">Valor acumulado hoje</label>
              <input
                id="goal-manual"
                type="text"
                inputmode="decimal"
                formControlName="manualAmount"
              />
              <span class="hint">Você atualiza este valor à mão; o sistema não o calcula.</span>
              <app-field-errors [messages]="error().fields['manualAmount'] ?? []" />
            </div>
          }
        } @else {
          <fieldset class="sources">
            <legend>Fonte do progresso</legend>

            @for (option of sourceOptions; track option.value) {
              <label class="source" [class.selected]="sourceType() === option.value">
                <input
                  type="radio"
                  name="sourceType"
                  [value]="option.value"
                  [checked]="sourceType() === option.value"
                  (change)="pickSource(option.value)"
                />
                <span class="source-body">
                  <span class="source-title">
                    {{ option.label }}
                    @if (option.recommended) {
                      <span class="badge">recomendada</span>
                    }
                  </span>
                  <span class="source-description">{{ option.description }}</span>

                  @if (sourceType() === option.value) {
                    @switch (option.value) {
                      @case ('CARTEIRA') {
                        <select formControlName="sourceWalletId" aria-label="Carteira">
                          <option value="">Selecione a carteira…</option>
                          @for (wallet of wallets.wallets(); track wallet.id) {
                            <option [value]="wallet.id">{{ wallet.name }}</option>
                          }
                        </select>
                      }
                      @case ('CLASSE_ATIVO') {
                        <select formControlName="sourceAssetClass" aria-label="Classe de ativo">
                          <option value="">Selecione a classe…</option>
                          @for (item of assetClasses; track item.value) {
                            <option [value]="item.value">{{ item.label }}</option>
                          }
                        </select>
                      }
                      @case ('CUSTODIANTE') {
                        <select formControlName="sourceCustodianId" aria-label="Custodiante">
                          <option value="">Selecione o custodiante…</option>
                          @for (custodian of custodians.custodians(); track custodian.id) {
                            <option [value]="custodian.id">{{ custodian.name }}</option>
                          }
                        </select>
                      }
                      @case ('MANUAL') {
                        <input
                          type="text"
                          inputmode="decimal"
                          formControlName="manualAmount"
                          placeholder="Valor acumulado hoje"
                          aria-label="Valor acumulado hoje"
                        />
                      }
                    }
                  }
                </span>
              </label>
            }

            <!-- O aviso mora aqui, no momento da escolha: depois de salvar não
                 há como corrigir a fonte. -->
            <p class="warning" role="note">
              Escolha com cuidado: a fonte define o significado do progresso e
              <strong>não pode ser trocada depois</strong>. Corrigir exige criar outra meta.
            </p>

            @if (missingSourceField()) {
              <app-field-errors [messages]="[missingSourceField()]" />
            }
          </fieldset>
        }

        <div class="form-actions">
          <button type="button" class="btn secondary" (click)="dismissed.emit()">Cancelar</button>
          <button type="submit" class="btn" [disabled]="saving()">
            {{ saving() ? 'Salvando…' : 'Salvar' }}
          </button>
        </div>
      </form>
    </app-modal>
  `,
  styles: `
    fieldset.sources {
      margin: 0 0 1rem;
      padding: 0;
      border: 0;
    }
    fieldset.sources legend {
      padding: 0;
      margin-bottom: 0.5rem;
      font-size: 0.875rem;
      font-weight: 600;
    }
    label.source {
      display: flex;
      gap: 0.6rem;
      padding: 0.7rem 0.8rem;
      margin-bottom: 0.5rem;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      cursor: pointer;
    }
    label.source.selected {
      border-color: #1d4ed8;
      background: #f8faff;
    }
    label.source input[type='radio'] {
      margin-top: 0.2rem;
    }
    .source-body {
      display: flex;
      flex-direction: column;
      gap: 0.2rem;
    }
    .source-title {
      font-weight: 600;
      font-size: 0.9375rem;
    }
    .source-description {
      color: #4b5563;
      font-size: 0.8125rem;
    }
    .source-body select,
    .source-body input[type='text'] {
      margin-top: 0.4rem;
      padding: 0.45rem 0.6rem;
      border: 1px solid #d1d5db;
      border-radius: 8px;
      font-family: inherit;
      font-size: 0.875rem;
    }
    .warning {
      margin: 0.25rem 0 0;
      padding: 0.6rem 0.8rem;
      border: 1px solid #fde68a;
      border-radius: 8px;
      background: #fffbeb;
      color: #78350f;
      font-size: 0.8125rem;
    }
    .source-locked {
      margin-bottom: 1rem;
      padding: 0.7rem 0.8rem;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      background: #f9fafb;
      font-size: 0.9375rem;
    }
    .source-locked .hint {
      display: block;
      margin-top: 0.25rem;
      color: #6b7280;
      font-size: 0.8125rem;
    }
  `,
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
