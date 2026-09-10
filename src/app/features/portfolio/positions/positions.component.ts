import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Position } from '../../../core/models/portfolio.models';
import { CardComponent } from '../../../shared/components/card.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state.component';
import { SkeletonComponent } from '../../../shared/components/skeleton.component';
import { IconTileComponent } from '../../../shared/components/icon-tile.component';
import { IconComponent } from '../../../shared/components/icon.component';
import { BadgeDirective } from '../../../shared/directives/badge.directive';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { DataTableDirective } from '../../../shared/directives/data-table.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { DecimalPipe } from '../../../shared/pipes/decimal.pipe';
import { frasesDistintas } from '../../../shared/format/api-notes';
import { QuantityPipe } from '../../../shared/pipes/quantity.pipe';
import { ASSET_CLASS_LABELS, assetClassTone } from '../../../shared/format/asset-class';
import { AssetsService } from '../../../core/services/assets.service';
import { CustodiansService } from '../../../core/services/custodians.service';
import { PositionsService } from '../../../core/services/positions.service';
import { TermComponent } from '../../../shared/components/term.component';
import { quoteAgeLabel } from '../../../shared/format/quote-age';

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
    DecimalPipe,
    QuantityPipe,
    CardComponent,
    EmptyStateComponent,
    SkeletonComponent,
    IconTileComponent,
    IconComponent,
    BadgeDirective,
    ButtonDirective,
    DataTableDirective,
  ],
  templateUrl: './positions.component.html',
  styleUrl: './positions.component.scss',
})
export class PositionsComponent {
  private readonly service = inject(PositionsService);

  /**
   * A JANELA DO YIELD, uma vez para a tabela inteira.
   *
   * ⚠️ **Texto da API, e a tela não escreve o dela** — no dia em que a janela
   * mudar, uma frase escrita aqui continuaria afirmando a antiga com o número
   * seguindo igual. Mesma regra do `answers`. Sai UMA vez porque ela é da
   * tabela, não da linha: repetida em cinquenta linhas viraria ruído, e é a
   * mesma decisão que o rodapé do benchmark da série já tomou.
   */
  protected readonly yieldWindowLabel = computed(
    () => this.positions().find((p) => p.yieldOnCost)?.yieldOnCost?.windowLabel ?? '',
  );

  /**
   * O que o yield NÃO diz, e as recusas — uma vez cada.
   *
   * ⚠️ **A recusa NÃO desce para a linha**, e é a mesma razão do rodapé do
   * benchmark: as frases têm duzentas letras e as razões se repetem entre
   * papéis (a carteira toda comprada no mesmo mês, o mesmo aporte). Repetidas
   * em cinquenta linhas viram o defeito que `gainCaveats` já corrigiu.
   *
   * ⚠️ **E a ressalva só entra quando há TAXA**, pelo mesmo motivo medido na
   * rodada do CDI: sem número ela qualifica coisa nenhuma, e quando a recusa
   * é da base de custo as duas nomeiam os mesmos valores.
   */
  protected readonly yieldNotes = computed(() =>
    frasesDistintas(
      this.positions().flatMap((p) => [
        p.yieldOnCost?.percent ? p.yieldOnCost.doesNotAnswer : null,
        p.yieldOnCost?.refusedBecause,
      ]),
    ),
  );

  /** Há pelo menos uma taxa desenhada na tabela. */
  protected readonly hasYieldRate = computed(() =>
    this.positions().some((p) => p.yieldOnCost?.percent),
  );
  private readonly assets = inject(AssetsService);
  private readonly custodians = inject(CustodiansService);

  protected readonly positions = signal<Position[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly includeZero = signal(false);
  protected readonly viewMode = signal<'list' | 'table'>('list');

  /**
   * Quantas linhas caíram no custo por falta de cotação.
   *
   * O aviso do rodapé sai daqui, e não de "alguma linha tem `marketValue`
   * nulo": a contagem é o que permite dizer QUANTAS, e uma carteira com
   * dez papéis e dois sem preço é diferente de uma com dez sem preço.
   */
  protected readonly semCotacao = computed(
    () => this.positions().filter((p) => p.valuation === 'COST').length,
  );

  /** A idade da cotação, sempre com a data do pregão junto. */
  protected quoteAge(position: Position): string {
    return position.priceAsOf ? quoteAgeLabel(position.priceAsOf) : '';
  }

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
    this.custodians.custodians().length === 0 ? '/ajustes/corretoras' : '/ajustes/ativos',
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
  /**
   * Casas decimais do preço médio, por classe.
   *
   * A API devolve `avgPrice` com 8 casas para todo ativo, e exibir as 8
   * sempre dava "R$ 62,37466667" para uma ação — exato e ilegível, numa
   * coluna onde custo total e todo o resto do app têm duas. As 8 servem à
   * cripto, onde a fração É o valor; ação e BDR se leem em centavos.
   *
   * Isto é decisão de APRESENTAÇÃO, que é do front: o valor recebido não é
   * convertido nem arredondado em lugar nenhum — só é formatado com menos
   * casas, e o Intl apara zero à direita.
   */
  protected priceDigits(assetClass: string): number {
    return assetClass === 'CRIPTO' ? 8 : 2;
  }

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
