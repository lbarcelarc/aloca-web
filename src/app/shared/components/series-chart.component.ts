import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
  ElementRef,
  viewChild,
} from '@angular/core';
import { formatMoney } from '../format/decimal-format';

/**
 * Gráfico de séries temporais em SVG, escrito à mão.
 *
 * POR QUE NÃO UMA BIBLIOTECA
 * --------------------------
 * A decisão foi tomada em 18/08/2026 comparando com ngx-charts e ApexCharts,
 * e o que a pesou não foi peso de bundle (embora conte: o inicial do app tem
 * ~280 KB, e as duas somam de 200 KB a 500 KB por dois gráficos):
 *
 * **Formatação.** Biblioteca de gráfico recebe `number[]` e formata os
 * próprios eixos e tooltips. Seria justamente aí que o `parseFloat` voltaria
 * a decidir o que o usuário lê, contra a regra que o projeto mantém desde o
 * primeiro dia — valor monetário vem como string da API e é apresentado a
 * partir dela. Aqui os números entram só como COORDENADA; todo texto sai da
 * string original, inclusive o rótulo do topo do eixo Y, que é o valor máximo
 * real da série e não um tick calculado.
 *
 * **Acessibilidade.** `<title>`/`<desc>` próprios e a série disponível como
 * tabela na tela, coisa que as duas fazem mal.
 *
 * A LEITURA DE VALOR — e por que ela NÃO é um eixo Y rotulado
 * -----------------------------------------------------------
 * ⚠️ Medido em 05/09/2026: os dois gráficos do app tinham **zero** elementos
 * `<text>`. Havia um único valor solto acima do desenho e o rótulo do eixo X
 * no rodapé — nenhuma marca entre eles. Num app de dinheiro isso custa caro,
 * e o custo apareceu numa pergunta concreta: na série a mercado a renda fixa
 * sai de R$ 20.000,00 para R$ 21.324,10 em oito meses, e a linha PARECE reta
 * porque a escala é dominada por uma curva de ações que vai a R$ 84.120. O
 * crescimento existe, está correto e estava ilegível.
 *
 * ⚠️ **A saída NÃO foi rotular as linhas de grade**, e a recusa é a mesma que
 * este arquivo já registrava: um tick em R$ 21.030,25 é dinheiro que o FRONT
 * inventou — valor derivado, apresentado com a mesma cara dos que vieram da
 * API. É a regra de topo do projeto, e um eixo Y é justamente onde ela se
 * quebra sem ninguém notar.
 *
 * O que entrou no lugar é a LEITURA POR PONTO: um índice ativo, uma guia
 * vertical, e a legenda mostrando o valor de cada série NAQUELE ponto. Todo
 * número exibido é a string original de `point.values`, formatada para
 * exibição e nunca calculada. O índice ativo começa no ÚLTIMO ponto, que é o
 * que a pergunta usual quer ("quanto vale agora"), e anda com o ponteiro ou
 * com as setas do teclado.
 *
 * O eixo X, esse sim, ganhou rótulo: `ChartPoint.label` é texto que o CHAMADOR
 * fornece (o mês, o ano) e não envolve dinheiro nenhum.
 *
 * O QUE SE ABRE MÃO — leia antes de trocar
 * ----------------------------------------
 * Não há zoom, pan, legenda interativa, animação de transição, eixo Y com
 * ticks rotulados (ver a recusa acima) nem tratamento de séries com escalas
 * muito diferentes. Se a feature precisar de qualquer uma dessas coisas,
 * escrever à mão deixa de compensar e trocar por ApexCharts é o caminho — o
 * custo da troca é baixo de propósito: este componente é o único lugar que
 * desenha, e quem o usa passa apenas dados. Ao trocar, o ponto de atenção é
 * manter a formatação dos rótulos vindo das strings, e não delegar isso à
 * biblioteca.
 */

/** Um ponto da série: o eixo X e um valor por linha desenhada. */
export interface ChartPoint {
  x: number;
  values: Record<string, string>;
  /**
   * Rótulo do eixo X para este ponto ("Ago/26", "5 anos"). Texto do chamador,
   * nunca derivado aqui: só ele sabe se o X é mês de calendário ou contagem.
   */
  label?: string;
}

export interface ChartSeries {
  key: string;
  label: string;
  color: string;
  /** Linha tracejada, para séries de referência (ex: o que foi aportado). */
  dashed?: boolean;
}

const WIDTH = 640;
const HEIGHT = 260;
const PADDING = { top: 12, right: 12, bottom: 24, left: 12 };
/** Quantos rótulos de X cabem sem colidir na largura mínima da coluna. */
const MAX_X_TICKS = 6;

@Component({
  selector: 'app-series-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './series-chart.component.html',
  styleUrl: './series-chart.component.scss',
})
export class SeriesChartComponent {
  readonly points = input.required<ChartPoint[]>();
  readonly series = input.required<ChartSeries[]>();
  readonly ariaLabel = input.required<string>();
  /** Rótulo do eixo X, ex: "10 anos". */
  readonly xLabel = input<string>('');

  private readonly svg = viewChild<ElementRef<SVGSVGElement>>('svg');

  protected readonly width = WIDTH;
  protected readonly height = HEIGHT;
  protected readonly padding = PADDING;

  /**
   * Índice em leitura. `null` significa "nenhuma escolha do usuário ainda",
   * e aí vale o ÚLTIMO ponto — a pergunta usual é sobre agora, não sobre o
   * começo da série. Guardar o `null` em vez de já gravar o último índice é o
   * que faz a série trocar de tamanho sem deixar um índice velho apontando
   * para fora dela.
   */
  private readonly picked = signal<number | null>(null);

  protected readonly activeIndex = computed(() => {
    const total = this.points().length;
    if (total === 0) return -1;
    const chosen = this.picked();
    if (chosen === null) return total - 1;
    return Math.min(Math.max(chosen, 0), total - 1);
  });

  protected readonly activePoint = computed(() => this.points()[this.activeIndex()] ?? null);

  /** O rótulo do ponto em leitura, para a legenda dizer de quando ela fala. */
  protected readonly activeLabel = computed(() => this.activePoint()?.label ?? '');

  protected readonly gridLines = computed(() => {
    const usable = HEIGHT - PADDING.top - PADDING.bottom;
    return [0, 0.25, 0.5, 0.75].map((ratio) => PADDING.top + usable * ratio);
  });

  /**
   * Maior valor da série, em número — usado só para escalar o desenho.
   * O rótulo correspondente sai da string original (ver `maxLabel`).
   */
  private readonly maxValue = computed(() => {
    let max = 0;
    let raw = '0.00';
    for (const point of this.points()) {
      for (const value of Object.values(point.values)) {
        const numeric = Number(value);
        if (Number.isFinite(numeric) && numeric > max) {
          max = numeric;
          raw = value;
        }
      }
    }
    return { max, raw };
  });

  /** Topo do eixo: o maior valor REAL da série, formatado a partir da string. */
  protected readonly maxLabel = computed(() => formatMoney(this.maxValue().raw));

  protected readonly paths = computed(() =>
    this.series().map((spec) => ({
      key: spec.key,
      color: spec.color,
      dashed: spec.dashed ?? false,
      d: this.lineFor(spec.key),
    })),
  );

  /**
   * A LEGENDA É O MOSTRADOR.
   *
   * Ela já listava rótulo e cor; passa a listar também o valor da série no
   * ponto em leitura. É o que dispensa um balão flutuante — que precisaria de
   * lógica de posicionamento e sairia da tela na borda direita — e o que
   * transforma uma chave de cores num instrumento de leitura.
   *
   * ⚠️ `formatMoney` recebe a STRING que veio da API dentro do ponto. Nenhum
   * valor aqui é somado, dividido ou interpolado.
   */
  protected readonly readout = computed(() => {
    const point = this.activePoint();
    return this.series().map((spec) => {
      const raw = point?.values[spec.key];
      return {
        key: spec.key,
        label: spec.label,
        color: spec.color,
        dashed: spec.dashed ?? false,
        value: raw ? formatMoney(raw) : '',
      };
    });
  });

  /** Marcadores do ponto em leitura, um por série. */
  protected readonly activeDots = computed(() => {
    const index = this.activeIndex();
    if (index < 0) return [];
    return this.series()
      .map((spec) => {
        const point = this.coordinates(spec.key)[index];
        return point ? { key: spec.key, color: spec.color, x: point.x, y: point.y } : null;
      })
      .filter((dot): dot is { key: string; color: string; x: number; y: number } => dot !== null);
  });

  /** Posição da guia vertical, em coordenada do `viewBox`. */
  protected readonly guideX = computed(() => this.xAt(this.activeIndex()));

  /**
   * Os rótulos do eixo X. ⚠️ Só os que o chamador nomeou: sem `label`, não há
   * marca — inventar "1, 2, 3" aqui daria um eixo que não diz de quê.
   *
   * ⚠️ **ELES SÃO HTML, NÃO `<text>` DENTRO DO SVG — e isso foi medido.**
   * O desenho usa `preserveAspectRatio="none"` para esticar na horizontal
   * (a decisão de altura fixa e largura livre, no `.scss`), e `<text>` estica
   * junto: `vector-effect` conserta a espessura do traço e não faz nada por
   * glifo. Na tela, "Jan 26" saía deformado na horizontal. Por isso a posição
   * vem em PORCENTAGEM da largura e o rótulo é renderizado fora do SVG, onde
   * a tipografia é a da página.
   */
  protected readonly xTicks = computed(() => {
    const points = this.points();
    if (points.length === 0) return [];
    const step = Math.max(1, Math.ceil(points.length / MAX_X_TICKS));
    const ticks: { left: number; label: string; align: 'start' | 'middle' | 'end' }[] = [];
    for (let index = 0; index < points.length; index += step) {
      const label = points[index].label;
      if (label) ticks.push({ left: this.percentAt(index), label, align: 'middle' });
    }
    // O ÚLTIMO sempre entra: é o ponto que a leitura assume por padrão, e um
    // eixo que termina antes do fim da linha faz a curva parecer cortada.
    const last = points.length - 1;
    const lastLabel = points[last].label;
    if (lastLabel && ticks.at(-1)?.left !== this.percentAt(last)) {
      if (ticks.length >= MAX_X_TICKS) ticks.pop();
      ticks.push({ left: this.percentAt(last), label: lastLabel, align: 'end' });
    }
    if (ticks[0]) ticks[0].align = 'start';
    return ticks;
  });

  /** O ponteiro escolhe o ponto mais próximo na horizontal. */
  protected aponta(event: PointerEvent): void {
    const element = this.svg()?.nativeElement;
    const total = this.points().length;
    if (!element || total === 0) return;
    const box = element.getBoundingClientRect();
    if (box.width === 0) return;
    const usable = WIDTH - PADDING.left - PADDING.right;
    // Do pixel da tela para a coordenada do viewBox, e daí para o índice.
    const viewX = ((event.clientX - box.left) / box.width) * WIDTH;
    const ratio = total > 1 ? (viewX - PADDING.left) / usable : 0;
    this.picked.set(Math.round(ratio * (total - 1)));
  }

  /** Sair devolve a leitura ao último ponto, que é o padrão. */
  protected solta(): void {
    this.picked.set(null);
  }

  /**
   * Setas andam ponto a ponto. É o que torna a leitura alcançável sem
   * ponteiro — a tabela abaixo do gráfico continua sendo o caminho completo,
   * mas ela não existe em toda tela que usa este componente.
   */
  protected navega(event: KeyboardEvent): void {
    const total = this.points().length;
    if (total === 0) return;
    const current = this.activeIndex();
    if (event.key === 'ArrowRight') this.picked.set(Math.min(current + 1, total - 1));
    else if (event.key === 'ArrowLeft') this.picked.set(Math.max(current - 1, 0));
    else if (event.key === 'Home') this.picked.set(0);
    else if (event.key === 'End') this.picked.set(total - 1);
    else return;
    event.preventDefault();
  }

  /** A posição do ponto como porcentagem da largura, para posicionar em HTML. */
  private percentAt(index: number): number {
    return (this.xAt(index) / WIDTH) * 100;
  }

  private xAt(index: number): number {
    const points = this.points();
    if (points.length === 0 || index < 0) return PADDING.left;
    const minX = points[0].x;
    const maxX = points[points.length - 1].x;
    const spanX = maxX - minX || 1;
    const usableW = WIDTH - PADDING.left - PADDING.right;
    return PADDING.left + ((points[index].x - minX) / spanX) * usableW;
  }

  private lineFor(key: string): string {
    const points = this.coordinates(key);
    if (points.length === 0) return '';
    return `M${points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' L')}`;
  }

  /** Conversão para coordenada: aqui o número é geometria, nunca texto. */
  private coordinates(key: string): { x: number; y: number }[] {
    const points = this.points();
    if (points.length === 0) return [];

    const { max } = this.maxValue();
    const minX = points[0].x;
    const maxX = points[points.length - 1].x;
    const spanX = maxX - minX || 1;
    const usableW = WIDTH - PADDING.left - PADDING.right;
    const usableH = HEIGHT - PADDING.top - PADDING.bottom;
    const scale = max > 0 ? usableH / max : 0;

    return points.map((point) => {
      const value = Number(point.values[key] ?? '0');
      return {
        x: PADDING.left + ((point.x - minX) / spanX) * usableW,
        y: HEIGHT - PADDING.bottom - (Number.isFinite(value) ? value : 0) * scale,
      };
    });
  }
}
