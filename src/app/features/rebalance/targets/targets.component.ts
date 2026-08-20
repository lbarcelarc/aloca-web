import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { AllocationTarget } from '../../../core/models/rebalance.models';
import { AssetClass } from '../../../core/models/portfolio.models';
import { RouterLink } from '@angular/router';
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
import { EmptyStateComponent } from '../../../shared/components/empty-state.component';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { TermComponent } from '../../../shared/components/term.component';

@Component({
  selector: 'app-targets',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TermComponent,
    RouterLink,
    ReactiveFormsModule,
    ModalComponent,
    FieldErrorsComponent,
    EmptyStateComponent,
    ButtonDirective,
  ],
  templateUrl: './targets.component.html',
  styleUrl: './targets.component.scss',
})
export class TargetsComponent {
  protected readonly service = inject(RebalanceService);
  protected readonly assets = inject(AssetsService);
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
        this.loadError.set('Não foi possível carregar os alvos de alocação.');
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
        this.formError.set('Escolha a classe ou o ativo do alvo.');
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
        this.formError.set(describe(error, 'Não foi possível salvar o alvo.'));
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
        this.actionError.set(describe(error, 'Não foi possível excluir o alvo.'));
      },
    });
  }
}

/** A API explica bem as recusas de percentual; o 500 é o caso sem frase. */
function describe(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;
  if (error.status === 0) return 'Não foi possível falar com a API. Verifique sua conexão.';
  if (error.status === 500) {
    return 'Já existe um alvo para essa classe ou ativo. Altere o alvo existente em vez de criar outra.';
  }
  const raw = (error.error as { message?: unknown } | null)?.message;
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) return raw.filter((m): m is string => typeof m === 'string').join(' ');
  return fallback;
}
