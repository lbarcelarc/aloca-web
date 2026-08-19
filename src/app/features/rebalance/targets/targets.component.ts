import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { AllocationTarget } from '../../../core/models/rebalance.models';
import { AssetClass } from '../../../core/models/portfolio.models';
import { AssetsService } from '../../../core/services/assets.service';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import { ModalComponent } from '../../../shared/components/modal.component';
import { decimalValidator, toApiDecimal } from '../../../shared/format/decimal-input';
import { RebalanceService } from '../services/rebalance.service';
import {
  ASSET_CLASS_LABELS,
  allocatedPercentage,
  availableAssets,
  availableClasses,
  formatPercentage,
  freePercentage,
  groupByClass,
} from '../utils/allocation';

@Component({
  selector: 'app-targets',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ModalComponent, FieldErrorsComponent],
  template: `
    <header class="page-header">
      <h1>Metas de alocação</h1>
      <button type="button" class="btn" (click)="openCreate()">Nova meta</button>
    </header>

    <p class="intro muted">
      A meta diz quanto do patrimônio você quer em cada coisa. A simulação usa isso para sugerir
      onde aportar — e nunca sugere venda.
    </p>

    @if (actionError()) {
      <p class="form-error" role="alert">{{ actionError() }}</p>
    }

    @if (loading()) {
      <p class="muted">Carregando…</p>
    } @else if (loadError()) {
      <p class="form-error" role="alert">{{ loadError() }}</p>
    } @else if (service.targets().length === 0) {
      <div class="empty-state">
        <h2>Nenhuma meta definida</h2>
        <p>
          Defina quanto do patrimônio você quer em cada classe ou ativo. A soma pode ficar abaixo de
          100% — o que sobrar simplesmente não entra na conta do rebalanceamento.
        </p>
        <button type="button" class="btn" (click)="openCreate()">Nova meta</button>
      </div>
    } @else {
      <p class="allocated">
        <strong>{{ percent(allocated()) }}</strong> alocado ·
        <span class="muted">{{ percent(free()) }} livre</span>
      </p>

      <ul class="groups">
        @for (group of groups(); track group.assetClass) {
          <li>
            <header>
              <h2>{{ group.label }}</h2>
              @if (group.classTarget; as target) {
                <span class="pct">{{ percent(target.targetPercentage) }}</span>
              } @else {
                <span class="pct muted">sem meta de classe</span>
              }
            </header>

            @if (group.classTarget; as target) {
              <!-- A precedência é a parte não óbvia: o ativo com meta própria
                   sai do balde da classe. -->
              @if (group.assetTargets.length > 0) {
                <p class="precedence">
                  Vale para {{ group.label.toLowerCase() }} <strong>sem meta própria</strong>. Não
                  inclui:
                  @for (item of group.assetTargets; track item.target.id) {
                    {{ ticker(item) }} ({{ percent(item.target.targetPercentage) }}){{
                      $last ? '' : ', '
                    }}
                  }
                </p>
              }
              <div class="row-actions">
                <button type="button" class="btn link" (click)="openEdit(target)">
                  Alterar percentual
                </button>
                <button type="button" class="btn link danger-link" (click)="confirming.set(target)">
                  Excluir
                </button>
              </div>
            }

            @if (group.assetTargets.length > 0) {
              <ul class="assets">
                @for (item of group.assetTargets; track item.target.id) {
                  <li>
                    <span class="ticker">{{ ticker(item) }}</span>
                    <span class="pct">{{ percent(item.target.targetPercentage) }}</span>
                    <span class="row-actions">
                      <button type="button" class="btn link" (click)="openEdit(item.target)">
                        Alterar
                      </button>
                      <button
                        type="button"
                        class="btn link danger-link"
                        (click)="confirming.set(item.target)"
                      >
                        Excluir
                      </button>
                    </span>
                  </li>
                }
              </ul>
            }
          </li>
        }
      </ul>
    }

    @if (editing() !== null) {
      <app-modal
        [title]="editing()?.id ? 'Alterar percentual' : 'Nova meta de alocação'"
        (dismiss)="editing.set(null)"
      >
        <form [formGroup]="form" (ngSubmit)="save()">
          @if (formError()) {
            <div class="form-error" role="alert">{{ formError() }}</div>
          }

          @if (!editing()?.id) {
            <div class="field">
              <label for="target-kind">Aplicar a</label>
              <select id="target-kind" formControlName="kind" (change)="syncKind()">
                <option value="CLASS">Uma classe de ativo</option>
                <option value="ASSET">Um ativo específico</option>
              </select>
            </div>

            @if (kind() === 'CLASS') {
              <div class="field">
                <label for="target-class">Classe</label>
                <select id="target-class" formControlName="assetClass">
                  <option value="">Selecione…</option>
                  @for (item of classes(); track item) {
                    <option [value]="item">{{ label(item) }}</option>
                  }
                </select>
                @if (classes().length === 0) {
                  <span class="hint">Todas as classes já têm meta.</span>
                }
              </div>
            } @else {
              <div class="field">
                <label for="target-asset">Ativo</label>
                <select id="target-asset" formControlName="assetId">
                  <option value="">Selecione…</option>
                  @for (asset of assetOptions(); track asset.id) {
                    <option [value]="asset.id">{{ asset.ticker }} — {{ asset.name }}</option>
                  }
                </select>
                <span class="hint">
                  Meta por ativo tem precedência: ele sai do balde da classe, e a meta da classe
                  passa a valer só para os demais.
                </span>
              </div>
            }
          } @else {
            <p class="target-locked">
              <strong>{{ describe(editing()!) }}</strong>
              <span class="hint">O alvo da meta não muda; só o percentual.</span>
            </p>
          }

          <div class="field">
            <label for="target-percentage">Percentual-alvo</label>
            <input
              id="target-percentage"
              type="text"
              inputmode="decimal"
              formControlName="targetPercentage"
            />
            <span class="hint">
              Ainda cabem {{ percent(free()) }} nas metas. A soma de todas não pode passar de 100%.
            </span>
            @if (form.controls.targetPercentage.touched && form.controls.targetPercentage.errors) {
              <app-field-errors [messages]="['Informe um percentual válido, como 30 ou 15,5.']" />
            }
          </div>

          <div class="form-actions">
            <button type="button" class="btn secondary" (click)="editing.set(null)">
              Cancelar
            </button>
            <button type="submit" class="btn" [disabled]="busy()">
              {{ busy() ? 'Salvando…' : 'Salvar' }}
            </button>
          </div>
        </form>
      </app-modal>
    }

    @if (confirming(); as target) {
      <app-modal title="Excluir meta" (dismiss)="confirming.set(null)">
        <p>
          Excluir a meta de <strong>{{ describe(target) }}</strong
          >? Nenhum investimento é afetado — a meta só orienta a simulação de aporte.
        </p>
        <div class="form-actions">
          <button type="button" class="btn secondary" (click)="confirming.set(null)">
            Cancelar
          </button>
          <button type="button" class="btn danger" [disabled]="busy()" (click)="remove(target)">
            Excluir
          </button>
        </div>
      </app-modal>
    }
  `,
  styles: `
    .intro {
      margin: -0.5rem 0 1rem;
      max-width: 46rem;
      font-size: 0.875rem;
    }
    .allocated {
      margin: 0 0 1rem;
      font-size: 0.9375rem;
    }
    ul.groups {
      display: grid;
      gap: 1rem;
      grid-template-columns: repeat(auto-fill, minmax(22rem, 1fr));
      margin: 0;
      padding: 0;
      list-style: none;
    }
    ul.groups > li {
      padding: 1rem 1.25rem;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      background: #fff;
    }
    ul.groups header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 1rem;
    }
    ul.groups h2 {
      margin: 0;
      font-size: 1.0625rem;
    }
    .pct {
      font-variant-numeric: tabular-nums;
      font-weight: 600;
    }
    .precedence {
      margin: 0.5rem 0 0;
      color: #4b5563;
      font-size: 0.8125rem;
      line-height: 1.45;
    }
    ul.assets {
      margin: 0.75rem 0 0;
      padding: 0.5rem 0 0;
      border-top: 1px solid #f1f3f5;
      list-style: none;
    }
    ul.assets li {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.3rem 0;
      font-size: 0.875rem;
    }
    ul.assets .ticker {
      flex: 1;
      font-weight: 600;
    }
    .row-actions {
      display: flex;
      gap: 0.75rem;
      margin-top: 0.5rem;
    }
    ul.assets .row-actions {
      margin-top: 0;
    }
    .btn.link.danger-link {
      color: #b3261e;
    }
    .target-locked {
      margin: 0 0 1rem;
      padding: 0.7rem 0.85rem;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      background: #f9fafb;
    }
    .target-locked .hint {
      display: block;
      margin-top: 0.2rem;
      color: #6b7280;
      font-size: 0.8125rem;
    }
  `,
})
export class TargetsComponent {
  protected readonly service = inject(RebalanceService);
  private readonly assets = inject(AssetsService);
  private readonly builder = inject(FormBuilder);

  protected readonly form = this.builder.nonNullable.group({
    kind: ['CLASS'],
    assetClass: [''],
    assetId: [''],
    targetPercentage: ['', [Validators.required, decimalValidator]],
  });

  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly loadError = signal('');
  protected readonly actionError = signal('');
  protected readonly formError = signal('');
  protected readonly editing = signal<Partial<AllocationTarget> | null>(null);
  protected readonly confirming = signal<AllocationTarget | null>(null);
  protected readonly kind = signal<'CLASS' | 'ASSET'>('CLASS');

  protected readonly groups = computed(() =>
    groupByClass(this.service.targets(), this.assets.assets()),
  );
  protected readonly allocated = computed(() => allocatedPercentage(this.service.targets()));
  protected readonly free = computed(() => freePercentage(this.service.targets()));
  /** Alvo já usado responderia 500 na API — ver CLAUDE.md. */
  protected readonly classes = computed(() => availableClasses(this.service.targets()));
  protected readonly assetOptions = computed(() =>
    availableAssets(this.service.targets(), this.assets.assets()),
  );

  protected readonly percent = formatPercentage;
  protected readonly label = (assetClass: AssetClass) => ASSET_CLASS_LABELS[assetClass];

  constructor() {
    forkJoin({ targets: this.service.list(), assets: this.assets.list() }).subscribe({
      next: () => this.loading.set(false),
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível carregar as metas de alocação.');
      },
    });
  }

  protected ticker(item: { asset?: { ticker: string }; target: AllocationTarget }): string {
    return item.asset?.ticker ?? 'ativo não encontrado';
  }

  protected describe(target: Partial<AllocationTarget>): string {
    if (target.assetClass) return ASSET_CLASS_LABELS[target.assetClass];
    const asset = this.assets.assets().find((item) => item.id === target.assetId);
    return asset ? asset.ticker : 'ativo não encontrado';
  }

  protected openCreate(): void {
    this.form.reset({ kind: 'CLASS', assetClass: '', assetId: '', targetPercentage: '' });
    this.kind.set('CLASS');
    this.formError.set('');
    this.editing.set({});
  }

  protected openEdit(target: AllocationTarget): void {
    this.form.reset({
      kind: target.assetClass ? 'CLASS' : 'ASSET',
      assetClass: target.assetClass ?? '',
      assetId: target.assetId ?? '',
      targetPercentage: target.targetPercentage,
    });
    this.formError.set('');
    this.editing.set(target);
  }

  protected syncKind(): void {
    this.kind.set(this.form.controls.kind.value as 'CLASS' | 'ASSET');
    this.form.patchValue({ assetClass: '', assetId: '' });
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;

    const value = this.form.getRawValue();
    const target = this.editing();
    const percentage = toApiDecimal(value.targetPercentage);

    if (!target?.id) {
      const alvoInformado = this.kind() === 'CLASS' ? value.assetClass : value.assetId;
      if (!alvoInformado) {
        this.formError.set('Escolha a classe ou o ativo da meta.');
        return;
      }
    }

    this.busy.set(true);
    this.formError.set('');
    const request = target?.id
      ? this.service.update(target.id, percentage)
      : this.service.create(
          this.kind() === 'CLASS'
            ? { assetClass: value.assetClass as AssetClass, targetPercentage: percentage }
            : { assetId: value.assetId, targetPercentage: percentage },
        );

    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.editing.set(null);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.formError.set(describe(error, 'Não foi possível salvar a meta.'));
      },
    });
  }

  protected remove(target: AllocationTarget): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.actionError.set('');
    this.service.remove(target.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.confirming.set(null);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.confirming.set(null);
        this.actionError.set(describe(error, 'Não foi possível excluir a meta.'));
      },
    });
  }
}

/** A API explica bem as recusas de percentual; o 500 é o caso sem frase. */
function describe(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;
  if (error.status === 0) return 'Não foi possível falar com a API. Verifique sua conexão.';
  if (error.status === 500) {
    return 'Já existe uma meta para esse alvo. Altere a meta existente em vez de criar outra.';
  }
  const raw = (error.error as { message?: unknown } | null)?.message;
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) return raw.filter((m): m is string => typeof m === 'string').join(' ');
  return fallback;
}
