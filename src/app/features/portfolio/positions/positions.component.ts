import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Position } from '../../../core/models/portfolio.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { QuantityPipe } from '../../../shared/pipes/quantity.pipe';
import { ASSET_CLASS_LABELS } from '../assets/assets.component';
import { AssetsService } from '../../../core/services/assets.service';
import { CustodiansService } from '../../../core/services/custodians.service';
import { PositionsService } from '../../../core/services/positions.service';

/**
 * Tela principal da carteira: posições consolidadas por ativo + custodiante.
 *
 * Preço médio e quantidade vêm calculados da API e são apenas apresentados —
 * nenhuma conta acontece aqui. O preço médio é exibido com casas
 * significativas (até 8) porque cripto usa a escala inteira; ação, na prática,
 * cai em duas ou três.
 */
@Component({
  selector: 'app-positions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MoneyPipe, QuantityPipe],
  template: `
    <header class="page-header">
      <h1>Posições</h1>
      <div class="actions">
        <label class="inline">
          <input type="checkbox" [checked]="includeZero()" (change)="toggleZeroed()" />
          Mostrar posições zeradas
        </label>
        <a class="btn" routerLink="/portfolio/operations/new">Registrar operação</a>
      </div>
    </header>

    @if (loadError()) {
      <p class="form-error" role="alert">{{ loadError() }}</p>
    }

    @if (loading()) {
      <p class="muted">Carregando posições…</p>
    } @else if (positions().length === 0) {
      <div class="empty-state">
        <h2>Nenhuma posição ainda</h2>
        @if (missingSetup(); as missing) {
          <p>
            Antes de registrar operações, cadastre {{ missing }}. A posição nasce da primeira compra
            que você registrar.
          </p>
          <a class="btn" [routerLink]="setupLink()">{{ setupLabel() }}</a>
        } @else {
          <p>
            Cadastro pronto. Registre a primeira compra para a posição aparecer aqui com quantidade
            e preço médio.
          </p>
          <a class="btn" routerLink="/portfolio/operations/new">Registrar operação</a>
        }
      </div>
    } @else {
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Ativo</th>
              <th>Custodiante</th>
              <th class="numeric">Quantidade</th>
              <th class="numeric">Preço médio</th>
              <th class="numeric">Custo total</th>
              <th class="numeric"></th>
            </tr>
          </thead>
          <tbody>
            @for (position of positions(); track position.asset.id + position.custodian.id) {
              <tr>
                <td>
                  <strong>{{ position.asset.ticker }}</strong>
                  <span class="badge">{{ classLabel(position.asset.class) }}</span>
                  <div class="muted small">{{ position.asset.name }}</div>
                </td>
                <td>{{ position.custodian.name }}</td>
                <td class="numeric">{{ position.quantity | quantity }}</td>
                <td class="numeric">{{ position.avgPrice | money: 8 }}</td>
                <td class="numeric">{{ position.totalCost | money }}</td>
                <td class="numeric">
                  <a
                    class="btn link"
                    [routerLink]="['/portfolio/operations/new']"
                    [queryParams]="{
                      type: 'SELL',
                      assetId: position.asset.id,
                      custodianId: position.custodian.id,
                    }"
                  >
                    Vender
                  </a>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <p class="muted small footnote">
        Quantidade e preço médio vêm calculados da API. A custódia é contada por custodiante: o
        mesmo ativo em duas corretoras aparece em duas linhas.
      </p>
    }
  `,
  styles: `
    .actions {
      display: flex;
      align-items: center;
      gap: 1rem;
    }
    .inline {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      font-size: 0.875rem;
      color: #4b5563;
    }
    .small {
      font-size: 0.8125rem;
    }
    .badge {
      margin-left: 0.5rem;
    }
    .footnote {
      margin-top: 0.75rem;
    }
    a.btn {
      display: inline-block;
      text-decoration: none;
    }
  `,
})
export class PositionsComponent {
  private readonly service = inject(PositionsService);
  private readonly assets = inject(AssetsService);
  private readonly custodians = inject(CustodiansService);

  protected readonly positions = signal<Position[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly includeZero = signal(false);

  /** O que ainda falta cadastrar para conseguir registrar uma operação. */
  protected readonly missingSetup = computed(() => {
    const semCustodiante = this.custodians.custodians().length === 0;
    const semAtivo = this.assets.assets().length === 0;
    if (semCustodiante && semAtivo) return 'uma corretora e um ativo';
    if (semCustodiante) return 'uma corretora';
    if (semAtivo) return 'um ativo';
    return '';
  });

  protected readonly setupLink = computed(() =>
    this.custodians.custodians().length === 0 ? '/portfolio/custodians' : '/portfolio/assets',
  );

  protected readonly setupLabel = computed(() =>
    this.custodians.custodians().length === 0 ? 'Cadastrar corretora' : 'Cadastrar ativo',
  );

  constructor() {
    this.load();
    // Alimentam o estado vazio: sem eles não dá para dizer o que falta cadastrar.
    this.assets.list().subscribe({ error: () => undefined });
    this.custodians.list().subscribe({ error: () => undefined });
  }

  protected classLabel(value: string): string {
    return ASSET_CLASS_LABELS[value] ?? value;
  }

  protected toggleZeroed(): void {
    this.includeZero.update((value) => !value);
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.service.list(this.includeZero()).subscribe({
      next: (positions) => {
        this.positions.set(positions);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível carregar as posições.');
      },
    });
  }
}
