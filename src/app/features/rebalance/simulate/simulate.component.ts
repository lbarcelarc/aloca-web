import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { RebalanceSimulation } from '../../../core/models/rebalance.models';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import { decimalValidator, toApiDecimal } from '../../../shared/format/decimal-input';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { RebalanceService } from '../services/rebalance.service';
import { AssetsService } from '../../../core/services/assets.service';
import {
  ASSET_CLASS_LABELS,
  classHasCarvedAssets,
  formatPercentage,
  isAssetTarget,
} from '../utils/allocation';
import { EmptyStateComponent } from '../../../shared/components/empty-state.component';
import { ButtonDirective } from '../../../shared/directives/button.directive';

@Component({
  selector: 'app-simulate',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MoneyPipe,
    FieldErrorsComponent,
    EmptyStateComponent,
    ButtonDirective,
  ],
  templateUrl: './simulate.component.html',
  styleUrl: './simulate.component.scss',
})
export class SimulateComponent {
  protected readonly service = inject(RebalanceService);
  private readonly assets = inject(AssetsService);
  private readonly builder = inject(FormBuilder);

  protected readonly form = this.builder.nonNullable.group({
    amount: ['', [Validators.required, decimalValidator]],
  });

  protected readonly result = signal<RebalanceSimulation | null>(null);
  protected readonly running = signal(false);
  protected readonly error = signal('');
  protected readonly loadingTargets = signal(true);

  protected readonly unallocated = computed(() => {
    const value = this.result()?.unallocatedAmount;
    return !!value && /[1-9]/.test(value);
  });

  protected readonly percent = formatPercentage;
  protected readonly label = (assetClass: keyof typeof ASSET_CLASS_LABELS) =>
    ASSET_CLASS_LABELS[assetClass];

  /** A recomendação nasceu de uma meta do próprio ativo? */
  protected ownTarget(assetId: string | null): boolean {
    return isAssetTarget(this.service.targets(), assetId);
  }

  /** A classe teve ativos recortados dela por meta própria? */
  protected carved(assetClass: keyof typeof ASSET_CLASS_LABELS): boolean {
    return classHasCarvedAssets(this.service.targets(), this.assets.assets(), assetClass);
  }

  constructor() {
    this.assets.ensureLoaded();
    this.service.list().subscribe({
      next: () => this.loadingTargets.set(false),
      error: () => this.loadingTargets.set(false),
    });
  }

  /** Espaço ainda sem meta, a partir do total que a própria API devolveu. */
  protected freeSpace(data: RebalanceSimulation): number {
    return Math.max(0, 100 - Number(data.totalAllocatedTargetPercentage));
  }

  protected simulate(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.running()) return;

    this.running.set(true);
    this.error.set('');
    this.service
      .simulate({ contributionAmount: toApiDecimal(this.form.getRawValue().amount) })
      .subscribe({
        next: (simulation) => {
          this.result.set(simulation);
          this.running.set(false);
        },
        error: (error: unknown) => {
          this.running.set(false);
          this.result.set(null);
          this.error.set(describe(error));
        },
      });
  }
}

function describe(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) return 'Não foi possível simular o aporte.';
  if (error.status === 0) return 'Não foi possível falar com a API. Verifique sua conexão.';
  const raw = (error.error as { message?: unknown } | null)?.message;
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) return raw.filter((m): m is string => typeof m === 'string').join(' ');
  return 'Não foi possível simular o aporte.';
}
