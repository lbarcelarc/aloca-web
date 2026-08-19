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

@Component({
  selector: 'app-simulate',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, MoneyPipe, FieldErrorsComponent],
  template: `
    <header class="page-header">
      <h1>Simular aporte</h1>
    </header>

    @if (loadingTargets()) {
      <p class="muted">Carregando…</p>
    } @else if (service.targets().length === 0) {
      <div class="empty-state">
        <h2>Defina as metas primeiro</h2>
        <p>
          A simulação compara o seu patrimônio com as metas de alocação para dizer onde aportar. Sem
          metas, não há o que comparar.
        </p>
        <a class="btn" routerLink="/rebalance/targets">Definir metas de alocação</a>
      </div>
    } @else {
      <form class="card" [formGroup]="form" (ngSubmit)="simulate()">
        <div class="field">
          <label for="contribution">Quanto você tem para aportar</label>
          <input id="contribution" type="text" inputmode="decimal" formControlName="amount" />
          @if (form.controls.amount.touched && form.controls.amount.errors) {
            <app-field-errors [messages]="['Informe um valor, como 1000 ou 1.500,00.']" />
          }
        </div>
        <button type="submit" class="btn" [disabled]="running()">
          {{ running() ? 'Calculando…' : 'Simular' }}
        </button>
      </form>

      @if (error()) {
        <p class="form-error" role="alert">{{ error() }}</p>
      }

      @if (result(); as data) {
        <p class="summary muted">
          Patrimônio de {{ data.currentTotalPatrimony | money }} mais o aporte de
          {{ data.contributionAmount | money }} =
          <strong>{{ data.newTotalPatrimony | money }}</strong
          >. As sugestões abaixo consideram esse total.
        </p>

        <h2 class="section">Recomendações de compra</h2>
        @if (data.recommendations.length === 0) {
          <p class="muted">
            Nenhuma compra sugerida: nenhuma meta está abaixo do alvo com este aporte.
          </p>
        } @else {
          <ul class="recommendations">
            @for (item of data.recommendations; track item.assetClass + (item.assetId ?? '')) {
              <li>
                <header>
                  <span class="action">
                    @if (item.assetTicker) {
                      Comprar {{ item.suggestedAmount | money }} em
                      <strong>{{ item.assetTicker }}</strong>
                    } @else {
                      Aplicar {{ item.suggestedAmount | money }} em
                      <strong>{{ label(item.assetClass) }}</strong>
                    }
                  </span>
                  <span class="target">
                    {{ label(item.assetClass) }} {{ percent(item.targetPercentage) }}
                  </span>
                </header>
                <p class="numbers muted">
                  hoje {{ item.currentValue | money }} · alvo {{ item.targetValue | money }} ·
                  faltam {{ item.gap | money }}
                </p>
                <!-- Texto pronto da API: renda fixa não tem "comprar mais
                     cotas", o aporte é uma aplicação nova. -->
                @if (item.note) {
                  <p class="note">{{ item.note }}</p>
                }
                <!-- Meta própria e meta de classe chegam com a mesma forma;
                     só o cruzamento com as metas cadastradas distingue. -->
                @if (ownTarget(item.assetId)) {
                  <p class="note muted">Meta própria deste ativo.</p>
                } @else if (!item.note) {
                  <p class="note muted">
                    Meta da classe {{ label(item.assetClass) }}: vale para os ativos
                    <strong>sem meta própria</strong>.
                    @if (item.assetTicker) {
                      Entre eles, a sugestão aponta {{ item.assetTicker }}.
                    }
                  </p>
                }
              </li>
            }
          </ul>
        }

        @if (data.alerts.length > 0) {
          <!-- Seção separada, sem botão e sem verbo no imperativo: alerta de
               concentração é informação, não item de checklist. O motor nunca
               sugere venda. -->
          <section class="alerts" role="note">
            <h2>Só para você saber — concentração acima do alvo</h2>
            <ul>
              @for (alert of data.alerts; track alert.assetClass + (alert.assetId ?? '')) {
                <li>
                  <span class="what">
                    {{ alert.assetTicker ?? label(alert.assetClass) }} está
                    <strong>{{ percent(alert.excessPercentage) }} acima do alvo</strong>
                    @if (!alert.assetId && carved(alert.assetClass)) {
                      <span class="scope">(sem os ativos com meta própria)</span>
                    }
                  </span>
                  <span class="numbers">
                    hoje {{ alert.currentValue | money }} · alvo {{ alert.targetValue | money }} ·
                    meta {{ percent(alert.targetPercentage) }}
                  </span>
                </li>
              }
            </ul>
            <p class="explain">
              Não há ação sugerida aqui. Este sistema nunca recomenda venda: vender gera imposto e a
              decisão é sua. Aportando nas outras metas, a concentração se corrige sozinha com o
              tempo.
            </p>
          </section>
        }

        @if (unallocated()) {
          <p class="unallocated">
            <strong>{{ data.unallocatedAmount | money }}</strong> do aporte ficaram fora das
            recomendações porque suas metas somam
            {{ percent(data.totalAllocatedTargetPercentage) }} do patrimônio, não 100%. Esse
            dinheiro não sumiu: ele simplesmente não tem meta que o direcione — defina metas para os
            {{ percent(freeSpace(data)) }} restantes se quiser incluí-lo.
          </p>
        }
      }
    }
  `,
  styles: `
    .card {
      display: flex;
      align-items: flex-end;
      gap: 1rem;
      max-width: 32rem;
      padding: 1.25rem;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      background: #fff;
    }
    .card .field {
      flex: 1;
      margin-bottom: 0;
    }
    a.btn {
      display: inline-block;
      text-decoration: none;
    }
    .summary {
      margin: 1.25rem 0 0;
      max-width: 46rem;
      font-size: 0.9375rem;
    }
    h2.section {
      margin: 1.5rem 0 0.75rem;
      font-size: 1.0625rem;
    }
    ul.recommendations {
      display: grid;
      gap: 0.75rem;
      grid-template-columns: repeat(auto-fill, minmax(24rem, 1fr));
      margin: 0;
      padding: 0;
      list-style: none;
    }
    ul.recommendations li {
      padding: 0.9rem 1.1rem;
      border: 1px solid #bfdbfe;
      border-radius: 12px;
      background: #f8faff;
    }
    ul.recommendations header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 0.35rem;
    }
    .action {
      font-size: 1rem;
      color: #1e3a8a;
    }
    .target {
      font-size: 0.75rem;
      color: #4b5563;
      white-space: nowrap;
    }
    .numbers {
      margin: 0;
      font-size: 0.8125rem;
      font-variant-numeric: tabular-nums;
    }
    .note {
      margin: 0.4rem 0 0;
      font-size: 0.8125rem;
      line-height: 1.45;
    }
    .alerts {
      margin-top: 1.75rem;
      padding: 1rem 1.25rem;
      border: 1px solid #fde68a;
      border-radius: 12px;
      background: #fffbeb;
      color: #78350f;
    }
    .alerts h2 {
      margin: 0 0 0.6rem;
      font-size: 0.9375rem;
    }
    .alerts ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .alerts li {
      padding: 0.35rem 0;
      border-bottom: 1px solid #fef3c7;
    }
    .alerts li:last-child {
      border-bottom: 0;
    }
    .alerts .what {
      display: block;
      font-size: 0.9375rem;
    }
    .alerts .scope {
      color: #92400e;
      font-size: 0.8125rem;
    }
    .alerts .numbers {
      display: block;
      color: #92400e;
    }
    .alerts .explain {
      margin: 0.75rem 0 0;
      font-size: 0.8125rem;
      line-height: 1.5;
    }
    .unallocated {
      margin: 1.5rem 0 0;
      max-width: 46rem;
      padding: 0.85rem 1.1rem;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      background: #f9fafb;
      font-size: 0.875rem;
      line-height: 1.5;
    }
  `,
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
