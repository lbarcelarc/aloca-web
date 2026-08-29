import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import { AssetClass } from '../../../core/models/portfolio.models';
import { PatrimonyBasis, PatrimonySnapshot } from '../../../core/models/patrimony.models';
import { CaptureFailure, backfillFailure, captureFailure } from './patrimony-capture-failure';
import { PatrimonyService } from '../../../core/services/patrimony.service';
import {
  ChartPoint,
  ChartSeries,
  SeriesChartComponent,
} from '../../../shared/components/series-chart.component';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { MonthPickerComponent } from '../../../shared/components/month-picker.component';
import { DataTableDirective } from '../../../shared/directives/data-table.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { currentMonth, monthLabel } from '../../../shared/format/month';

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
    SeriesChartComponent,
    ButtonDirective,
    DataTableDirective,
    MoneyPipe,
    MonthPickerComponent,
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
   * Confirmação antes de remover, e ela não é cerimônia: em MARKET, fora do
   * mês recém-fechado, remover é PERDA DEFINITIVA — não há backfill e o preço
   * daquele fechamento não volta. O texto da consequência vem da API, que é
   * quem sabe se o ponto é recapturável.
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
      ? this.snapshots().filter((s) => s.composition?.positionsAtCost > 0)
          .length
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
   * A série a mercado é MAIS CURTA que a de custo, e isso é o estado
   * CORRETO — não erro de carregamento.
   *
   * A de custo é reconstruível do ledger inteiro; a de mercado só é
   * capturável, um fechamento por vez, e não aceita backfill porque o
   * sistema só conhece o preço de hoje. Sem esta frase, um gráfico com um
   * ponto ao lado de outro com sete parece falha.
   */
  protected readonly marketIsShort = computed(
    () => this.monthsByBasis().MARKET < this.monthsByBasis().COST,
  );

  protected readonly points = computed<ChartPoint[]>(() =>
    this.snapshots().map((snapshot, index) => ({
      x: index,
      values: Object.fromEntries(
        snapshot.byClass.map((entry) => [entry.assetClass as AssetClass, entry.value]),
      ),
    })),
  );

  protected readonly latest = computed(() => this.snapshots().at(-1) ?? null);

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
    this.load();
  }

  /**
   * Descarta o ponto do mês escolhido para poder capturá-lo de novo.
   *
   * NÃO é regravar: regravar poria a foto de hoje no lugar do histórico em
   * silêncio, e é o que a API recusa com razão. Descartar é ato deliberado, e
   * a resposta traz o valor removido — o único registro que resta dele.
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
    this.service.backfill().subscribe({
      next: (result) => {
        this.busy.set(false);
        this.stale.set('');
        this.snapshots.set(result.snapshots);
        this.lastBackfill.set(
          `${result.monthsCaptured} mês(es) gravados` +
            (result.monthsRecalculated > 0 ? `, ${result.monthsRecalculated} recalculados` : '') +
            (result.from && result.to
              ? ` — de ${monthLabel(result.from.slice(0, 7))} a ${monthLabel(result.to.slice(0, 7))}.`
              : '.'),
        );
      },
      error: (error: HttpErrorResponse) => {
        this.busy.set(false);
        // O backfill de MARKET é RECUSADO pela API, e não é limitação
        // temporária: o sistema só conhece o preço de hoje, e usá-lo para
        // meses passados inventaria histórico. A frase vem de lá.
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
    this.service.capture(this.captureMonth() || undefined, this.basis()).subscribe({
      next: (result) => {
        this.busy.set(false);
        this.stale.set(result.staleMonthsWarning ?? '');
        this.load();
      },
      error: (error: HttpErrorResponse) => {
        this.busy.set(false);
        this.captureError.set(captureFailure(error, this.basis()));
      },
    });
  }
}
