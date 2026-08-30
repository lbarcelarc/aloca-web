import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CacheRegistry, ServerCache } from '../../../core/cache/server-cache';
import { DashboardService } from '../../dashboard/services/dashboard.service';
import { DashboardSummary } from '../../../core/models/dashboard.models';
import { AssetClass } from '../../../core/models/portfolio.models';
import { ClassValuation } from '../../../core/models/dashboard.models';
import { RouterLink } from '@angular/router';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { quoteAgeLabel } from '../../../shared/format/quote-age';
import { MoneyComponent } from '../../../shared/components/money.component';
import { CardComponent } from '../../../shared/components/card.component';

const CLASS_LABELS: Record<AssetClass, string> = {
  ACAO: 'Ações',
  BDR: 'BDRs',
  CRIPTO: 'Cripto',
  RENDA_FIXA: 'Renda fixa',
};

/**
 * QUATRO valores, e por isso um mapa e não um ternário.
 *
 * Tratar como booleano ("tem cotação ou não") perderia justamente `MISTA`,
 * que é o caso da classe com papel cotado E papel sem cotação — e que um
 * rótulo binário não consegue dizer. `MODEL` também não é "sem cotação":
 * renda fixa não tem preço de mercado por natureza, não por falta.
 */
const VALUATION_LABELS: Record<ClassValuation, string> = {
  MARKET: 'a mercado',
  COST: 'a custo, sem cotação',
  MODEL: 'a modelo, com os juros contratados',
  MISTA: 'parte a mercado, parte a custo',
};

const CLASS_COLORS: Record<AssetClass, string> = {
  ACAO: '#1d4ed8',
  BDR: '#7c3aed',
  CRIPTO: '#b45309',
  RENDA_FIXA: '#047857',
};

@Component({
  selector: 'app-patrimony-total',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyComponent, MoneyPipe, ButtonDirective, RouterLink, CardComponent],
  templateUrl: './patrimony-total.component.html',
  styleUrl: './patrimony-total.component.scss',
})
export class PatrimonyTotalComponent implements ServerCache {
  private readonly dashboard = inject(DashboardService);

  /**
   * ESTADO PRÓPRIO, e não o `DashboardStore`.
   *
   * O store é provido pela tela Início e morre com ela. Este número agora é a
   * tese de Investimentos, e uma tela não pode depender do estado de outra
   * para mostrar o próprio assunto. O `DashboardService` é `providedIn:
   * 'root'`, então isto é uma chamada à mesma rota, não uma rota nova.
   */
  protected readonly state = signal<{
    loading: boolean;
    error: boolean;
    data: DashboardSummary | null;
  }>({
    loading: true,
    error: false,
    data: null,
  });

  private readonly caches = inject(CacheRegistry);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.load();
    // O bloco é a TESE da tela: ele precisa saber de escrita feita na própria
    // tela, e é o primeiro cache registrado por um componente — por isso sai
    // do registro quando é destruído.
    this.caches.register(this);
    this.destroyRef.onDestroy(() => this.caches.unregister(this));
  }

  protected load(): void {
    this.state.set({ loading: true, error: false, data: null });
    this.fetch();
  }

  /**
   * DEPOIS DE ESCREVER, O NÚMERO SE ATUALIZA — sem F5.
   *
   * Este bloco carregava uma vez no construtor e nunca mais. Registrar uma
   * compra navega de volta para `/investimentos`, o componente é reaproveitado
   * e o herói continuava no valor anterior — medido na produção em 30/08/2026:
   * "PATRIMÔNIO · A MERCADO — R$ 0,00 — Nada registrado ainda" logo acima de
   * uma tabela listando R$ 4.355,00. O mesmo acontecia ao cadastrar um CDB.
   *
   * A causa é a que o `CacheRegistry` já resolveu para as listas de raiz: quem
   * escreve não é quem exibe. A diferença é que este estado mora num
   * componente e não num serviço `root`, e por isso ninguém o havia
   * registrado.
   *
   * A RECARGA É SILENCIOSA, e essa parte é decisão, não detalhe: `load()`
   * limpa `data` e volta ao esqueleto, o que trocaria um número velho por um
   * vazio piscando a cada escrita. Aqui o valor anterior fica na tela até o
   * novo chegar, e só então é substituído.
   */
  refreshAfterWrite(): void {
    this.fetch();
  }

  private fetch(): void {
    this.dashboard.summary().subscribe({
      next: (data) => this.state.set({ loading: false, error: false, data }),
      // Um erro na recarga não pode apagar o número que está na tela: ele foi
      // lido de verdade, e some sozinho na próxima navegação.
      error: () =>
        this.state.update((current) =>
          current.data ? current : { loading: false, error: true, data: null },
        ),
    });
  }

  protected readonly composition = computed(() => this.state().data?.compositionByClass ?? []);

  /**
   * DE QUE o número é feito — vem pronto da API e é renderizado como veio.
   *
   * A frase de `answers` MUDA conforme haja ou não linha a custo ("vale
   * hoje" contra "vale hoje, com 2 posições entrando a CUSTO"). Reescrevê-la
   * aqui a congelaria num dos dois casos, que é exatamente o defeito que
   * este bloco tinha antes: um parágrafo fixo dizendo "posições entram pelo
   * custo", que passou a ser mentira no dia em que a cotação existiu.
   */
  protected readonly patrimony = computed(() => this.state().data?.patrimonyComposition ?? null);

  /** `MARKET` ou `COST` — o carimbo sai daqui, não de texto fixo. */
  protected readonly basis = computed(() => this.state().data?.patrimonyBasis ?? 'COST');

  protected readonly basisLabel = computed(() =>
    this.basis() === 'MARKET' ? 'a mercado' : 'a custo',
  );

  /**
   * A idade do total é a cotação MAIS VELHA, e é a API que a escolhe.
   *
   * A mais nova diria que o número é fresco quando metade dele não é — por
   * isso a tela não procura o máximo entre as linhas, usa o que veio.
   */
  protected readonly priceAge = computed(() => {
    const oldest = this.patrimony()?.oldestPriceAsOf;
    return oldest ? quoteAgeLabel(oldest) : '';
  });

  /**
   * Aviso de cobertura da renda fixa indexada. `null` na maioria das
   * respostas — quando vem, o patrimônio acima está apurado só até onde a
   * série do CDI alcança.
   */
  protected readonly coverageWarning = computed(
    () => this.state().data?.fixedIncomeCoverageWarning ?? '',
  );

  protected readonly label = (assetClass: AssetClass) => CLASS_LABELS[assetClass];

  /** Rótulo dos QUATRO valores. Valor novo na API cai em texto vazio, não numa mentira. */
  protected readonly valuationLabel = (valuation: ClassValuation) =>
    VALUATION_LABELS[valuation] ?? '';
  protected readonly color = (assetClass: AssetClass) => CLASS_COLORS[assetClass];

  /** Geometria da barra: o percentual já vem pronto da API. */
  protected width(percentage: string): number {
    const value = Number(percentage);
    return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  }
}
