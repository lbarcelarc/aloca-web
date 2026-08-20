import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Position } from '../../../core/models/portfolio.models';
import { CardComponent } from '../../../shared/components/card.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state.component';
import { SkeletonComponent } from '../../../shared/components/skeleton.component';
import { BadgeDirective } from '../../../shared/directives/badge.directive';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { DataTableDirective } from '../../../shared/directives/data-table.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { QuantityPipe } from '../../../shared/pipes/quantity.pipe';
import { ASSET_CLASS_LABELS } from '../assets/assets.component';
import { assetClassTone } from '../asset-class-tone';
import { AssetsService } from '../../../core/services/assets.service';
import { CustodiansService } from '../../../core/services/custodians.service';
import { PositionsService } from '../../../core/services/positions.service';
import { TermComponent } from '../../../shared/components/term.component';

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
  imports: [
    TermComponent,
    RouterLink,
    MoneyPipe,
    QuantityPipe,
    CardComponent,
    EmptyStateComponent,
    SkeletonComponent,
    BadgeDirective,
    ButtonDirective,
    DataTableDirective,
  ],
  templateUrl: './positions.component.html',
  styleUrl: './positions.component.scss',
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

  /** Tom categórico do selo — ver `asset-class-tone.ts`. */
  protected readonly classTone = assetClassTone;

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
