import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AssetClass } from '../../../core/models/portfolio.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { DashboardStore } from '../dashboard.store';

const CLASS_LABELS: Record<AssetClass, string> = {
  ACAO: 'Ações',
  BDR: 'BDRs',
  CRIPTO: 'Cripto',
  RENDA_FIXA: 'Renda fixa',
};

const CLASS_COLORS: Record<AssetClass, string> = {
  ACAO: '#1d4ed8',
  BDR: '#7c3aed',
  CRIPTO: '#b45309',
  RENDA_FIXA: '#047857',
};

@Component({
  selector: 'app-patrimony-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe],
  template: `
    <section class="block hero">
      @if (state().loading) {
        <p class="muted">Somando seu patrimônio…</p>
      } @else if (state().error) {
        <p class="muted">
          Não foi possível carregar o patrimônio.
          <button type="button" class="btn link" (click)="store.loadSummary()">
            Tentar de novo
          </button>
        </p>
      } @else if (state().data; as summary) {
        <span class="label">Patrimônio</span>
        <strong class="total">{{ summary.data.totalPatrimony | money }}</strong>

        @if (composition().length > 0) {
          <!-- A largura vem do percentage que a API já calculou. -->
          <div class="bar" role="presentation">
            @for (item of composition(); track item.assetClass) {
              <span
                [style.width.%]="width(item.percentage)"
                [style.background]="color(item.assetClass)"
              ></span>
            }
          </div>
          <ul class="legend">
            @for (item of composition(); track item.assetClass) {
              <li>
                <span class="dot" [style.background]="color(item.assetClass)"></span>
                {{ label(item.assetClass) }}
                <strong>{{ item.value | money }}</strong>
                <span class="muted">{{ item.percentage }}%</span>
              </li>
            }
          </ul>
        } @else {
          <p class="muted empty">
            Nada registrado ainda. Cadastre operações ou aplicações para ver seu patrimônio aqui.
          </p>
        }

        <!-- Mesma ressalva da tela de carteiras: a base é mista. -->
        <p class="basis muted">
          Posições entram pelo <strong>custo</strong> (o que foi pago, não cotação de mercado) e a
          renda fixa pelo valor de hoje, com os juros contratados. Nenhuma cotação de bolsa entra
          nessa conta.
        </p>
      }
    </section>
  `,
  styles: `
    .block.hero {
      padding: 1.25rem 1.5rem;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      background: #fff;
    }
    .label {
      display: block;
      color: #6b7280;
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .total {
      display: block;
      margin: 0.15rem 0 0.9rem;
      font-size: 2.25rem;
      font-variant-numeric: tabular-nums;
    }
    .bar {
      display: flex;
      height: 0.6rem;
      overflow: hidden;
      border-radius: 999px;
      background: #f1f3f5;
    }
    ul.legend {
      display: flex;
      gap: 1.25rem;
      flex-wrap: wrap;
      margin: 0.75rem 0 0;
      padding: 0;
      list-style: none;
      font-size: 0.875rem;
    }
    ul.legend li {
      display: flex;
      align-items: center;
      gap: 0.35rem;
    }
    .dot {
      width: 0.6rem;
      height: 0.6rem;
      border-radius: 999px;
    }
    .basis {
      margin: 1rem 0 0;
      max-width: 48rem;
      font-size: 0.75rem;
      line-height: 1.5;
    }
    .empty {
      margin: 0;
    }
  `,
})
export class PatrimonyBlockComponent {
  protected readonly store = inject(DashboardStore);
  protected readonly state = this.store.summary;

  protected readonly composition = computed(() => this.state().data?.data.compositionByClass ?? []);

  protected readonly label = (assetClass: AssetClass) => CLASS_LABELS[assetClass];
  protected readonly color = (assetClass: AssetClass) => CLASS_COLORS[assetClass];

  /** Geometria da barra: o percentual já vem pronto da API. */
  protected width(percentage: string): number {
    const value = Number(percentage);
    return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  }
}
