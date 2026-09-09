import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import { AssetClass } from '../../../core/models/portfolio.models';
import {
  PatrimonyBasis,
  PatrimonySnapshot,
  SnapshotHistoryGap,
  SnapshotMonthlyGain,
  SnapshotPriceSource,
} from '../../../core/models/patrimony.models';
import { gainStateOf, type GainState } from '../../../shared/format/gain-state';
import { frasesDistintas } from '../../../shared/format/api-notes';
import { DecimalPipe } from '../../../shared/pipes/decimal.pipe';
import { CaptureFailure, backfillFailure, captureFailure } from './patrimony-capture-failure';
import { PatrimonyService } from '../../../core/services/patrimony.service';
import {
  ChartPoint,
  ChartSeries,
  SeriesChartComponent,
} from '../../../shared/components/series-chart.component';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { CardComponent } from '../../../shared/components/card.component';
import { CollapsibleNoteComponent } from '../../../shared/components/collapsible-note.component';
import { IconTileComponent } from '../../../shared/components/icon-tile.component';
import { MonthPickerComponent } from '../../../shared/components/month-picker.component';
import { SignedValueComponent } from '../../../shared/components/signed-value.component';
import { DataTableDirective } from '../../../shared/directives/data-table.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { currentMonth, monthLabel, shortMonthLabel } from '../../../shared/format/month';

/** As quatro classes, na ordem em que a API as devolve. */
const SERIES: ChartSeries[] = [
  { key: 'ACAO', label: 'Ações', color: 'var(--class-acao)' },
  { key: 'BDR', label: 'BDRs', color: 'var(--chart-bdr)' },
  { key: 'CRIPTO', label: 'Cripto', color: 'var(--class-cripto)' },
  { key: 'RENDA_FIXA', label: 'Renda fixa', color: 'var(--class-renda-fixa)' },
];

/**
 * Evolução do patrimônio, mês a mês, por classe.
 *
 * O RÓTULO É DADO, NÃO DECORAÇÃO. A API manda `answers` e `doesNotAnswer` em
 * cada ponto, e a tela exibe os dois: patrimônio a custo responde "quanto eu
 * aportei ao longo do tempo" e NÃO responde "quanto rendeu". Quem lê um
 * gráfico ascendente sem essa frase conclui a segunda coisa, que exigiria
 * preço de mercado — base que o sistema não tem.
 *
 * `staleMonthsWarning` não é detalhe: quando um mês é recalculado (import
 * retroativo, operação com data antiga), os meses seguintes ficam obsoletos e
 * o gráfico desenha pontos que mentem. A tela mostra o aviso e oferece o
 * backfill, que é a correção.
 *
 * O botão de backfill existe porque NÃO HÁ CRON configurado — sem disparo
 * mensal, alguém precisa mandar reconstruir.
 */
@Component({
  selector: 'app-patrimony-series',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CardComponent,
    CollapsibleNoteComponent,
    IconTileComponent,
    SeriesChartComponent,
    ButtonDirective,
    DataTableDirective,
    DecimalPipe,
    MoneyPipe,
    MonthPickerComponent,
    SignedValueComponent,
  ],
  templateUrl: './patrimony-series.component.html',
  styleUrl: './patrimony-series.component.scss',
})
export class PatrimonySeriesComponent {
  private readonly service = inject(PatrimonyService);

  protected readonly snapshots = signal<PatrimonySnapshot[]>([]);

  /**
   * A base que o gráfico está desenhando. **Uma por vez, sempre.**
   *
   * NUNCA uma linha que muda de base no meio: o degrau entre "quanto eu
   * aportei" e "quanto vale" pareceria rendimento, e é exatamente para
   * impedir isso que o campo `basis` existe desde o primeiro ponto gravado.
   * Trocar aqui troca a SÉRIE inteira, não emenda.
   */
  protected readonly basis = signal<PatrimonyBasis>('COST');

  /**
   * Quantos meses cada base tem. As duas são carregadas a cada `load()`,
   * mesmo que só uma seja desenhada — é a comparação que explica por que a
   * MARKET é curta, e sem ela a série curta parece erro de carregamento.
   */
  protected readonly monthsByBasis = signal<Record<PatrimonyBasis, number>>({
    COST: 0,
    MARKET: 0,
  });
  /**
   * O RÓTULO CURTO DA BASE SELECIONADA, para as frases que precisam nomeá-la.
   *
   * Existe porque o vazio da série se contradizia com o bloco do patrimônio
   * acima: ele mostra o ganho do mês, que só existe a MERCADO, e aqui embaixo
   * "nenhum mês gravado ainda" saía com a série a CUSTO selecionada. As duas
   * frases eram verdadeiras, e lidas juntas pareciam conflito.
   */
  protected readonly basisLabel = computed(() =>
    this.basis() === 'COST' ? 'na série a custo' : 'na série a mercado',
  );

  /**
   * ⚠️ A RENDA FIXA REPETIDA NA BASE A CUSTO PRECISA SER DITA.
   *
   * Medido: um CDB de R$ 20.000,00 aplicado em janeiro aparece como
   * R$ 20.000,00 em TODOS os meses da série a custo, e a linha dele no
   * gráfico é perfeitamente reta. Está certo — em COST tudo é custo, e a
   * renda fixa entra pelo `principal`, que é o que foi aportado, não o que
   * rendeu. A mesma aplicação na série a mercado vai de R$ 20.000,00 a
   * R$ 21.324,10 nos mesmos oito meses.
   *
   * O problema é de LEITURA, não de cálculo: a coluna repetindo o mesmo valor
   * oito vezes, ao lado de uma linha reta, afirma com muita força que o papel
   * não rende — e a conclusão é falsa. O `doesNotAnswer` da API já diz isso,
   * mas é prosa acima do gráfico competindo com uma linha que diz o
   * contrário, e a linha ganha.
   *
   * Só aparece quando há renda fixa E a base é a custo: sem as duas coisas
   * não há o que explicar, e aviso que aparece sempre deixa de ser lido.
   */
  protected readonly rendaFixaACusto = computed(() => {
    if (this.basis() !== 'COST') return false;
    return this.snapshots().some((snapshot) =>
      snapshot.byClass.some(
        (entry) => entry.assetClass === 'RENDA_FIXA' && Number(entry.value) > 0,
      ),
    );
  });

  /**
   * A OUTRA base, quando ela tem meses — `null` quando não tem.
   *
   * `null` é resposta: sem meses do outro lado não há o que apontar, e a
   * frase extra viraria ruído. A contagem já vem carregada; as duas séries
   * são pedidas a cada `load()` justamente para que uma explique a outra.
   */
  protected readonly outraBaseComMeses = computed(() => {
    const outra: PatrimonyBasis = this.basis() === 'COST' ? 'MARKET' : 'COST';
    const meses = this.monthsByBasis()[outra];
    if (meses === 0) return null;
    return {
      meses,
      label: outra === 'COST' ? 'a custo' : 'a mercado',
    };
  });

  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly busy = signal(false);
  protected readonly stale = signal('');
  protected readonly lastBackfill = signal('');

  /**
   * A recusa da captura, com a frase da API e a saída certa para o caso.
   * `null` quando não houve recusa.
   */
  protected readonly captureError = signal<CaptureFailure | null>(null);

  /**
   * Os papéis que entraram pelo CUSTO na última gravação, com a razão.
   *
   * A nota vem pronta da API e é renderizada como veio. Uma posição a custo
   * dentro de um total "a mercado" é exatamente o que não pode ficar
   * implícito: ela está na soma, e a curva não denuncia.
   */
  protected readonly historyGaps = signal<SnapshotHistoryGap[]>([]);

  /** O que a última gravação mudou, quando mudou. Ver `recalculated`. */
  protected readonly rewritten = signal('');

  protected readonly chartSeries = SERIES;

  /**
   * Recorte da série. Vazio = tudo, que é o default — a pergunta usual é "de
   * onde vim", e ela quer o histórico inteiro. O recorte serve para olhar um
   * ano específico sem o gráfico achatar contra os primeiros meses.
   */
  protected readonly from = signal('');
  protected readonly to = signal('');

  /**
   * Mês a fechar. A API aceita `month` e assume o corrente quando omitido; a
   * tela deixa escolher porque fechar um mês antigo é o caso de quem acabou
   * de importar histórico e quer a série completa sem rodar o backfill
   * inteiro.
   */
  protected readonly captureMonth = signal(currentMonth());

  /**
   * Remover deixou de ser perda definitiva em 30/08/2026: as duas séries se
   * reconstroem. O que mudou não é "dá ou não dá", é DE QUEM cada uma
   * depende — COST volta do ledger, MARKET volta de um provedor externo que
   * pode não ter mais o papel. O texto da consequência vem da API, que é
   * quem sabe dizer isso; a tela não reescreve.
   */
  protected readonly removing = signal(false);
  protected readonly removed = signal('');
  protected readonly label = monthLabel;

  /**
   * `answers` é da SÉRIE: é o rótulo da base, igual em todos os pontos. Sai
   * do primeiro porque qualquer um serviria — e se um dia não servirem, o
   * `answersDisagree` abaixo denuncia em vez de o primeiro vencer calado.
   */
  protected readonly answers = computed(() => this.snapshots()[0]?.answers ?? '');

  /**
   * Salvaguarda: se os pontos discordarem do rótulo da base, isso é defeito
   * e precisa aparecer. Tomar o primeiro sem conferir é exatamente o hábito
   * que fez o `doesNotAnswer` mentir por sete meses.
   */
  protected readonly answersDisagree = computed(
    () => new Set(this.snapshots().map((s) => s.answers)).size > 1,
  );

  /**
   * O QUALIFICADOR FICA COLADO NO VALOR QUE ELE QUALIFICA.
   *
   * `doesNotAnswer` é DO PONTO desde que a API passou a derivá-lo do conteúdo
   * de cada mês. A legenda do gráfico mostrava o do PRIMEIRO ponto e o
   * declarava sobre a série inteira — uma frase que valia para um mês
   * afirmada sobre todos, e ela erra nos dois sentidos: esconde as posições a
   * custo dos meses que as têm, e inventa posições a custo nos meses limpos.
   *
   * O desenho que substituiu isso tem três lugares, nenhum atrás de hover:
   *
   * - a frase de cada mês vai na LINHA daquele mês, na tabela;
   * - o topo passa a dizer algo verdadeiro da SÉRIE (quantos meses não são
   *   inteiramente a preço), que é afirmação derivada de todos os pontos e
   *   não a frase de um deles promovida;
   * - o último ponto, que é o que se lê como "agora", mostra a frase dele
   *   por extenso, rotulada como sendo daquele mês.
   *
   * Tooltip foi descartado: a restrição é que a curva não ESCONDA que parte
   * do patrimônio é a custo, e o que só aparece no hover está escondido.
   * "A frase do pior ponto no topo" também: continua sendo a frase de um
   * ponto valendo por todos, e sobre um mês limpo ela é tão falsa quanto a
   * do primeiro.
   */
  protected readonly monthsNotFullyPriced = computed(() =>
    // SÓ em MARKET. Numa série a custo, "posição a custo" é o estado normal
    // e não uma ressalva: `answers` já diz que a base inteira é o que foi
    // pago. Alertar ali seria ruído em cima do rótulo que já está certo — e
    // aviso que aparece sempre é aviso que se aprende a ignorar.
    this.basis() === 'MARKET'
      ? this.snapshots().filter((s) => s.composition?.positionsAtCost > 0).length
      : 0,
  );

  /** A cotação mais VELHA da série inteira, que é a que define a idade dela. */
  protected readonly oldestPriceAsOf = computed(() => {
    const dates = this.snapshots()
      .map((s) => s.composition?.priceAsOf)
      .filter((date): date is string => Boolean(date));
    return dates.length === 0 ? null : dates.sort()[0];
  });

  /**
   * A série a mercado mais curta que a de custo deixou de ser o estado
   * CORRETO — e essa é a inversão que 30/08/2026 trouxe.
   *
   * Enquanto ela só era capturável, um ponto ao lado de sete era esperado, e
   * a tela dizia isso para que a diferença não parecesse falha. Hoje as duas
   * se reconstroem: a diferença virou trabalho pendente, e a saída é
   * reconstruir a série a mercado. Continuar chamando isso de "esperado"
   * seria explicar como natural um estado que tem conserto de um clique.
   */
  protected readonly marketIsShort = computed(
    () => this.monthsByBasis().MARKET < this.monthsByBasis().COST,
  );

  /**
   * Quantos pontos da série vieram de CAPTURA a preço de outro dia.
   *
   * A série pode misturar os dois, e a curva não tem como mostrar isso: um
   * ponto capturado em 14/09 com a quantidade de 31/07 desenha igual a um
   * reconstruído do fechamento de julho. O número aqui é o que permite dizer
   * que parte da série não é comparável com o resto no mesmo rigor — e a
   * saída é gravar aquele mês de novo, que agora reconstrói.
   */
  protected readonly capturedPoints = computed(() =>
    this.snapshots().filter((s) => s.priceSource === 'CAPTURE'),
  );

  protected readonly mixedPriceSources = computed(() => {
    const sources = new Set(
      this.snapshots()
        .map((s) => s.priceSource)
        .filter((source): source is SnapshotPriceSource => Boolean(source)),
    );
    return sources.size > 1;
  });

  /**
   * ⚠️ O `label` é o MÊS, e é o chamador que o fornece.
   *
   * O gráfico não tem como saber se o eixo X é calendário ou contagem — aqui
   * é calendário, e sem o rótulo a curva não dizia de quando falava. Vem
   * abreviado (`ago/26`) porque são até seis marcas numa coluna que no
   * telefone tem 350px; o nome por extenso está na tabela abaixo.
   */
  protected readonly points = computed<ChartPoint[]>(() =>
    this.snapshots().map((snapshot, index) => ({
      x: index,
      label: shortMonthLabel(snapshot.referenceMonth.slice(0, 7)),
      values: Object.fromEntries(
        snapshot.byClass.map((entry) => [entry.assetClass as AssetClass, entry.value]),
      ),
    })),
  );

  protected readonly latest = computed(() => this.snapshots().at(-1) ?? null);

  /**
   * A coluna de ganho SÓ existe a mercado.
   *
   * Numa série a custo a variação É o aporte — não há ganho para separar, e
   * uma coluna vazia em todas as linhas seria pior que a ausência dela:
   * campo vazio parece defeito, e quem lê ficaria procurando o número que
   * nunca vai vir. A API nem manda o campo lá, e a tela segue isso.
   */
  protected readonly showsGain = computed(() => this.basis() === 'MARKET');

  /**
   * A coluna de procedência só existe quando há o que marcar.
   *
   * É a mesma regra da coluna de ganho, e ela vale aqui pelo mesmo motivo:
   * numa série inteiramente reconstruída — o caso normal — a coluna ficava
   * VAZIA em todas as linhas, o que parece defeito de carregamento. Visto na
   * validação em tela.
   */
  protected readonly showsPriceSource = computed(() =>
    this.snapshots().some((snapshot) => snapshot.priceSource === 'CAPTURE'),
  );

  /**
   * O que o ganho NÃO vê, uma vez cada frase distinta.
   *
   * Sai em bloco no rodapé em vez de repetir a mesma sentença em cinquenta
   * linhas — mas SEM promover a frase de um ponto a legenda de todos, que é
   * o defeito que o `doesNotAnswer` do primeiro ponto já cometeu aqui uma
   * vez. As frases distintas aparecem TODAS; quando há uma só, é uma linha.
   *
   * O vazamento do provento está em todas elas, inclusive nas dos meses
   * calculados: dividendo não é registrado como saída da carteira, então na
   * data-ex o preço cai, a posição não muda e o ganho sai menor exatamente
   * pelo valor dele. No Brasil isso é quase toda carteira — a lista nunca
   * pode aparecer só quando houve recusa.
   */
  /**
   * HÁ ALGUM GANHO CALCULADO NA SÉRIE.
   *
   * A ressalva do provento qualifica um número; numa série de um ponto só
   * esse número não existe — a coluna diz "primeiro mês da série", que é
   * ausência por definição, e o bloco explicava o que o ganho não vê antes de
   * haver ganho. A ressalva continua aparecendo com TODOS os meses
   * calculados, que é o caso que ela existe para cobrir; o que ela deixa de
   * fazer é abrir a série.
   */
  protected readonly hasGain = computed(() =>
    this.snapshots().some((snapshot) => this.gainState(snapshot.monthlyGain) !== 'absent'),
  );

  /**
   * HÁ TAXA NA TABELA — e por isso a ressalva nomeia as duas coisas.
   *
   * ⚠️ **Numa razão o viés do provento é PIOR que no valor absoluto**: um
   * ganho de R$ 927,90 se compara com os dividendos que a pessoa viu cair na
   * conta; "0,92%" não se compara com nada. A ressalva não pode virar rodapé
   * anônimo no dia em que a coluna passou a mostrar uma taxa.
   *
   * ⚠️ **O que ela NÃO faz é descer para dentro de cada linha**, e isso é
   * declarado, não esquecido: a mesma sentença repetida em cinquenta linhas é
   * aviso que se aprende a ignorar — é o defeito que `gainCaveats` já corrigiu
   * uma vez aqui. O bloco fica colado à tabela, que é o objeto que carrega a
   * coluna. No card do patrimônio total, onde a taxa é UMA, ela está colada na
   * porcentagem de verdade.
   */
  protected readonly showsRate = computed(() =>
    this.snapshots().some((snapshot) => this.gainState(snapshot.monthlyGain) === 'value'),
  );

  protected readonly gainCaveats = computed(() =>
    frasesDistintas(this.snapshots().map((s) => s.monthlyGain?.doesNotAnswer)),
  );

  /**
   * O QUE A COMPARAÇÃO COM O CDI NÃO DIZ — e as recusas dela, uma vez cada.
   *
   * ⚠️ **Na TABELA a recusa do benchmark não desce para a linha, e isso é
   * decisão.** As razões são quase sempre as MESMAS em todos os meses — a
   * renda fixa domina a carteira inteira, ou o Banco Central não respondeu —,
   * e a frase da API tem umas trezentas letras. Repetida em cinquenta linhas
   * ela vira o defeito que `gainCaveats` já corrigiu aqui uma vez. A célula
   * mostra só o número quando ele existe; quem explica a ausência é este
   * bloco, colado à tabela.
   *
   * No card do patrimônio total é o contrário e pelo mesmo princípio: lá a
   * comparação é UMA, então a frase fica colada nela de verdade.
   */
  protected readonly benchmarkCaveats = computed(() =>
    frasesDistintas(
      this.snapshots().flatMap((s) => {
        const bench = s.monthlyGain?.benchmark;
        // ⚠️ A ressalva só acompanha um NÚMERO. No mês recusado pela fatia
        // dominante, ela e a recusa nomeiam o MESMO fato com os mesmos dois
        // valores — medido na tela com a API real. Ver `benchmarkCaveat` no
        // bloco do patrimônio total.
        return [bench?.percentOfIndex ? bench.doesNotAnswer : null, bench?.refusedBecause];
      }),
    ),
  );

  /** Há pelo menos um "% do CDI" na tabela. */
  protected readonly showsBenchmark = computed(() =>
    this.snapshots().some((s) => s.monthlyGain?.benchmark?.percentOfIndex),
  );

  /**
   * O estado da célula de ganho — a regra mora em `gain-state.ts`.
   *
   * Foi extraída quando a Início passou a receber o mesmo bloco em
   * `dashboard/summary`: duas classificações do mesmo dado divergiriam na
   * primeira mudança, e a que fica errada é sempre a que ninguém olha.
   */
  protected gainState(gain: SnapshotMonthlyGain | undefined): GainState {
    return gainStateOf(gain);
  }

  /**
   * Rótulo curto da procedência, para a coluna da tabela.
   *
   * Só aparece quando é CAPTURE: rotular todo ponto reconstruído seria
   * repetir o normal em cinquenta linhas, e o que precisa saltar é a
   * exceção. Ausência de rótulo é o caso bom, e a legenda da série explica.
   */
  protected priceSourceLabel(source: string | null | undefined): string {
    return source === 'CAPTURE' ? 'preço de outro dia' : '';
  }

  /** Rótulo curto da valorização, para a coluna da tabela. */
  protected valuationLabel(valuation: string | undefined): string {
    switch (valuation) {
      case 'MARKET':
        return 'a preço';
      case 'MODEL':
        return 'a modelo';
      case 'MISTA':
        return 'mista';
      default:
        return 'a custo';
    }
  }

  constructor() {
    this.load();
  }

  protected setRange(field: 'from' | 'to', value: string): void {
    (field === 'from' ? this.from : this.to).set(value);
    this.load();
  }

  /** Troca a SÉRIE inteira. Não emenda base nenhuma. */
  protected setBasis(basis: PatrimonyBasis): void {
    this.basis.set(basis);
    this.stale.set('');
    // As lacunas e o aviso de regravação são da última GRAVAÇÃO, não da
    // série carregada. Mantê-los ao trocar de base os faria falar sobre
    // números que não estão mais na tela.
    this.historyGaps.set([]);
    this.rewritten.set('');
    this.load();
  }

  /**
   * Descarta o ponto do mês escolhido.
   *
   * Não é mais a saída de uma recusa — capturar de novo passou a ser
   * permitido e regrava avisando. Continua existindo para o caso que a
   * regravação não resolve: um ponto sabidamente errado que se quer FORA da
   * série, porque ponto errado é pior que ponto nenhum. A resposta traz o
   * valor removido e de quem depende recuperá-lo.
   */
  protected removePoint(): void {
    if (this.removing()) return;
    this.removing.set(true);
    this.captureError.set(null);

    this.service.remove(this.captureMonth(), this.basis()).subscribe({
      next: (result) => {
        this.removing.set(false);
        this.removed.set(
          `Ponto de ${this.label(this.captureMonth())} removido (valia ` +
            `${result.removed.total}). ${result.consequence}`,
        );
        this.load();
      },
      error: (error: HttpErrorResponse) => {
        this.removing.set(false);
        this.captureError.set(captureFailure(error, this.basis()));
      },
    });
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set('');
    const range = { from: this.from() || undefined, to: this.to() || undefined };

    // As DUAS bases são pedidas, mesmo com uma desenhada: a contagem da
    // outra é o que explica a série curta. Consultas separadas de
    // propósito — pedir as duas juntas devolveria dois pontos por mês sem
    // dizer qual é qual.
    forkJoin({
      COST: this.service.series({ ...range, basis: 'COST' }),
      MARKET: this.service.series({ ...range, basis: 'MARKET' }),
    }).subscribe({
      next: (result) => {
        this.monthsByBasis.set({
          COST: result.COST.length,
          MARKET: result.MARKET.length,
        });
        this.snapshots.set(result[this.basis()]);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível carregar a série de patrimônio.');
      },
    });
  }

  /**
   * Reconstrói a série inteira. É idempotente e recalcula a partir do ledger,
   * então rodar duas vezes não faz mal — o que faz mal é NÃO rodar depois de
   * um import retroativo.
   */
  protected backfill(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.loadError.set('');
    this.captureError.set(null);
    // A BASE VAI JUNTO. Até 30/08/2026 esta chamada era sempre COST, porque
    // a série a mercado não era reconstruível — o botão reconstruía a outra
    // série sem dizer. Hoje ela é, e reconstruir olhando o gráfico a mercado
    // precisa reconstruir o que está na tela.
    this.service.backfill(this.basis()).subscribe({
      next: (result) => {
        this.busy.set(false);
        this.stale.set('');
        this.historyGaps.set(result.historyGaps ?? []);
        this.snapshots.set(result.snapshots);
        this.lastBackfill.set(
          `${result.monthsCaptured} ${result.monthsCaptured === 1 ? 'mês gravado' : 'meses gravados'}` +
            (result.monthsRecalculated > 0 ? `, ${result.monthsRecalculated} recalculados` : '') +
            (result.from && result.to
              ? ` — de ${monthLabel(result.from.slice(0, 7))} a ${monthLabel(result.to.slice(0, 7))}.`
              : '.'),
        );
      },
      error: (error: HttpErrorResponse) => {
        this.busy.set(false);
        // A recusa que existe hoje é o evento corporativo faltando, e ela
        // derruba a série inteira. A frase vem da API porque é ela que
        // nomeia ticker, data e razão — sem isso a recusa não teria saída.
        this.captureError.set(backfillFailure(error));
      },
    });
  }

  /**
   * Fecha um mês na base selecionada.
   *
   * As TRÊS recusas do MARKET têm frase própria — e a frase é a DA API, que
   * já nomeia o mês possível e explica por quê. Um "não foi possível gravar
   * o mês" genérico esconderia três situações diferentes com saídas
   * diferentes: esperar o mês virar, apagar a linha, ou usar COST.
   */
  protected capture(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.loadError.set('');
    this.captureError.set(null);
    this.rewritten.set('');
    this.service.capture(this.captureMonth() || undefined, this.basis()).subscribe({
      next: (result) => {
        this.busy.set(false);
        this.stale.set(result.staleMonthsWarning ?? '');
        this.historyGaps.set(result.historyGaps ?? []);
        // REGRAVAR NÃO PODE SER SILENCIOSO. Um ponto que existia mudou de
        // valor, e em MARKET a causa costuma ser boa (o ponto era uma
        // captura a preço de outro dia e virou o fechamento do próprio
        // mês) — mas "o número mudou e ninguém disse" é o defeito, não a
        // causa.
        this.rewritten.set(
          result.recalculated && result.previousTotal
            ? `O ponto de ${this.label(this.captureMonth())} já existia e foi ` +
                `regravado: valia ${result.previousTotal}, agora vale ` +
                `${result.snapshot.total}.`
            : '',
        );
        this.load();
      },
      error: (error: HttpErrorResponse) => {
        this.busy.set(false);
        this.captureError.set(captureFailure(error, this.basis()));
      },
    });
  }
}
