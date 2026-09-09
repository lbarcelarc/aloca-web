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
import { gainStateOf } from '../../../shared/format/gain-state';
import { monthLabel } from '../../../shared/format/month';
import { AssetClass } from '../../../core/models/portfolio.models';
import { ClassValuation } from '../../../core/models/dashboard.models';
import { RouterLink } from '@angular/router';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { DecimalPipe } from '../../../shared/pipes/decimal.pipe';
import { SignedValueComponent } from '../../../shared/components/signed-value.component';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { quoteAgeLabel } from '../../../shared/format/quote-age';
import { MoneyComponent } from '../../../shared/components/money.component';
import { CollapsibleNoteComponent } from '../../../shared/components/collapsible-note.component';
import { CardComponent } from '../../../shared/components/card.component';
import { IconTileComponent } from '../../../shared/components/icon-tile.component';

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
/**
 * OS QUATRO VALORES DE VALUATION, SEM VÍRGULA INTERNA.
 *
 * Havia dois mapas: um longo, que a legenda por classe usava, e este. Com a
 * legenda virando UMA linha que enumera as bases, o longo ficou sem consumidor
 * e saiu — a série de patrimônio tem o rótulo dela própria.
 *
 * Medido na tela em 02/09/2026: com os rótulos longos, a linha saía
 * "a mercado, a custo, sem cotação e a modelo, com os juros contratados" —
 * as vírgulas dos rótulos colidem com as do enumerado e o leitor conta CINCO
 * bases onde há três. Numa lista, o separador não pode aparecer dentro do
 * item.
 */
const VALUATION_CURTO: Record<ClassValuation, string> = {
  MARKET: 'a mercado',
  COST: 'a custo',
  MODEL: 'a modelo',
  MISTA: 'parte a mercado e parte a custo',
};

/**
 * ⚠️ ERAM HEX LITERAIS, E DE DUAS RODADAS ATRÁS.
 *
 * O mapa trazia `#1d4ed8 · #7c3aed · #b45309 · #047857` — a paleta ANTERIOR à
 * rodada de identidade, que o próprio `_tokens.scss` registra ter trocado
 * (`#047857` virou `#0f6c4a` ali). Congelados num literal de TS, eles ficavam
 * fora do alcance de qualquer varredura de `.scss` e **não mudavam com o
 * tema**: a barra do patrimônio pintava as classes com as cores claras mesmo
 * no escuro.
 *
 * Achado em 02/09/2026 ao aquecer a paleta categórica — o aquecimento não
 * chegaria aqui. Agora a cor sai do token, que é onde ela é medida.
 */
const CLASS_COLORS: Record<AssetClass, string> = {
  ACAO: 'var(--class-acao)',
  BDR: 'var(--class-bdr)',
  CRIPTO: 'var(--class-cripto)',
  RENDA_FIXA: 'var(--class-renda-fixa)',
};

@Component({
  selector: 'app-patrimony-total',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    CollapsibleNoteComponent,
    MoneyComponent,
    MoneyPipe,
    SignedValueComponent,
    ButtonDirective,
    RouterLink,
    CardComponent,
    IconTileComponent,
  ],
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
  /**
   * AS BASES PRESENTES, uma vez cada — não uma por classe.
   *
   * A legenda repetia o mesmo vocabulário em cada linha da composição: com
   * quatro classes, quatro "a mercado / a custo / a modelo". Aqui ela nomeia
   * só as bases que a carteira de fato tem, na ordem em que aparecem.
   *
   * Os quatro valores continuam distintos — MISTA é a classe com papel cotado
   * E papel sem cotação, e é o que um rótulo binário não diz.
   */
  protected readonly basesPresentes = computed(() => {
    const vistas: string[] = [];
    for (const item of this.composition()) {
      const rotulo = VALUATION_CURTO[item.valuation] ?? '';
      if (rotulo && !vistas.includes(rotulo)) vistas.push(rotulo);
    }
    if (vistas.length === 0) return '';
    if (vistas.length === 1) return `Tudo ${vistas[0]}.`;
    return `${vistas.slice(0, -1).join(', ')} e ${vistas[vistas.length - 1]}.`;
  });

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
  /**
   * O GANHO DO ÚLTIMO MÊS, colado no total que ele qualifica.
   *
   * Vem PRONTO de `dashboard/summary` — o mesmo bloco que a série mostra mês
   * a mês, e a mesma chamada que este componente já fazia. Derivá-lo do
   * último ponto da série seria uma segunda fonte de verdade para o mesmo
   * número.
   *
   * Fica em Investimentos, e não na Início, porque é aqui que o patrimônio
   * total mora: o ganho qualifica ESTE número, e sozinho numa tela de caixa
   * ele não teria o que qualificar.
   */
  protected readonly monthlyGain = computed(() => this.state().data?.monthlyGain ?? null);

  /**
   * ⚠️ Três estados, e o do meio é o que se erra: `absent` é "não há mês
   * anterior", que é o estado normal de toda série que começa e NÃO pede
   * alerta. A regra mora em `gain-state.ts`, compartilhada com a série.
   */
  protected readonly gainState = computed(() => gainStateOf(this.monthlyGain()?.gain));

  /**
   * HÁ NÚMERO EM REAIS — com ou sem taxa.
   *
   * `value` e `value-sem-taxa` desenham o MESMO cartão: o valor no distintivo,
   * o fluxo do mês ao lado e a ressalva embaixo. O que muda é só o que ocupa o
   * lugar da rentabilidade. Sem isto, cada `@if` do template repetiria a união
   * dos dois estados e o quarto estado nasceria esquecido em um deles.
   */
  protected readonly hasGainValue = computed(
    () => this.gainState() === 'value' || this.gainState() === 'value-sem-taxa',
  );

  /**
   * A RESSALVA NOMEIA A TAXA QUANDO A TAXA ESTÁ NA TELA.
   *
   * ⚠️ **Numa razão o viés do provento é PIOR que no valor absoluto**, e é por
   * isso que a ressalva não pode virar rodapé aqui: "R$ 927,90" se compara com
   * os dividendos que a pessoa viu cair na conta e permite descontar o viés de
   * cabeça; "0,92%" não se compara com nada — parece exato, e o dividendo
   * some dentro dele sem deixar rastro. A frase fica colada na porcentagem,
   * e o resumo diz que ela cobre as duas.
   */
  /**
   * ⚠️ A RESSALVA DO BENCHMARK SÓ EXISTE AO LADO DE UM NÚMERO.
   *
   * Ressalva sem número é ressalva sobre nada — e aqui ela não era só inútil,
   * era REPETIÇÃO. Medido na tela em 09/09/2026, com a API real: no mês
   * recusado pela fatia dominante, a recusa dizia *"R$ 9.500,00 dos
   * R$ 12.500,00 deste mês estão em renda fixa, que é a maior parte…"* e a
   * ressalva, três linhas abaixo, *"R$ 9.500,00 dos R$ 12.500,00 comparados
   * estão em renda fixa, e a parte indexada…"*. O mesmo fato duas vezes, com
   * os mesmos dois valores.
   *
   * É a mesma classe que a API já resolve entre `refusedBecause` e
   * `percentRefusedBecause` — só que um nível abaixo, e aqui quem decide é a
   * TELA: o texto da API está certo nos dois casos, o que não pode é os dois
   * aparecerem juntos. Nenhum teste pegou; só abrir a tela.
   */
  protected readonly benchmarkCaveat = computed(() => {
    const bench = this.monthlyGain()?.gain.benchmark;
    return bench?.percentOfIndex ? bench.doesNotAnswer : '';
  });

  protected readonly caveatSummary = computed(() => {
    if (this.gainState() !== 'value') return 'O que este ganho não inclui';
    return this.benchmarkCaveat()
      ? 'O que estes números não incluem'
      : 'O que este ganho e esta taxa não incluem';
  });

  /**
   * O MÊS A QUE O GANHO SE REFERE, sempre visível.
   *
   * A série a mercado é reconstruída sob demanda, então o último ponto pode
   * não ser o mês passado: quem não reconstrói há três meses tem o último
   * ponto três meses atrás. "Ganho do mês" sem dizer QUAL mês seria o número
   * certo com a frase errada.
   */
  protected readonly gainMonth = computed(() => {
    const mes = this.monthlyGain()?.referenceMonth;
    return mes ? monthLabel(mes).toLowerCase() : '';
  });

  protected readonly coverageWarning = computed(
    () => this.state().data?.fixedIncomeCoverageWarning ?? '',
  );

  protected readonly label = (assetClass: AssetClass) => CLASS_LABELS[assetClass];

  protected readonly color = (assetClass: AssetClass) => CLASS_COLORS[assetClass];

  /** Geometria da barra: o percentual já vem pronto da API. */
  protected width(percentage: string): number {
    const value = Number(percentage);
    return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  }
}
