import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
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
 * O QUE SE ABRE MÃO — leia antes de trocar
 * ----------------------------------------
 * Não há zoom, pan, tooltip por hover, legenda interativa, animação de
 * transição, eixos com ticks automáticos "bonitos" (aqui só há topo e base),
 * nem tratamento de séries com escalas muito diferentes. Se a feature precisar
 * de qualquer uma dessas coisas, escrever à mão deixa de compensar e trocar
 * por ApexCharts é o caminho — o custo da troca é baixo de propósito: este
 * componente é o único lugar que desenha, e quem o usa passa apenas dados.
 * Ao trocar, o ponto de atenção é manter a formatação dos rótulos vindo das
 * strings, e não delegar isso à biblioteca.
 */

/** Um ponto da série: o eixo X e um valor por linha desenhada. */
export interface ChartPoint {
  x: number;
  values: Record<string, string>;
}

export interface ChartSeries {
  key: string;
  label: string;
  color: string;
  /** Linha tracejada, para séries de referência (ex: o que foi aportado). */
  dashed?: boolean;
}

/** Faixa sombreada entre duas séries — o funil do Monte Carlo. */
export interface ChartBand {
  upperKey: string;
  lowerKey: string;
  color: string;
}

const WIDTH = 640;
const HEIGHT = 260;
const PADDING = { top: 12, right: 12, bottom: 24, left: 12 };

@Component({
  selector: 'app-series-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure>
      <svg
        [attr.viewBox]="'0 0 ' + width + ' ' + height"
        role="img"
        [attr.aria-label]="ariaLabel()"
        preserveAspectRatio="xMidYMid meet"
      >
        <title>{{ ariaLabel() }}</title>

        <!-- Linhas de grade sem rótulo: rotular cada uma exigiria inventar
             valores intermediários, que seriam dinheiro derivado. -->
        @for (line of gridLines(); track line) {
          <line
            [attr.x1]="padding.left"
            [attr.x2]="width - padding.right"
            [attr.y1]="line"
            [attr.y2]="line"
            class="grid"
          />
        }

        @if (bandPath(); as path) {
          <path [attr.d]="path" [attr.fill]="band()!.color" class="band" />
        }

        @for (path of paths(); track path.key) {
          <path
            [attr.d]="path.d"
            [attr.stroke]="path.color"
            [attr.stroke-dasharray]="path.dashed ? '6 4' : null"
            class="line"
          />
        }

        <line
          [attr.x1]="padding.left"
          [attr.x2]="width - padding.right"
          [attr.y1]="height - padding.bottom"
          [attr.y2]="height - padding.bottom"
          class="axis"
        />
      </svg>

      <figcaption>
        <span class="axis-top">{{ maxLabel() }}</span>
        <span class="axis-x">{{ xLabel() }}</span>
      </figcaption>
    </figure>
  `,
  styles: `
    figure {
      margin: 0;
    }
    svg {
      display: block;
      width: 100%;
      height: auto;
    }
    .grid {
      stroke: #f1f3f5;
      stroke-width: 1;
    }
    .axis {
      stroke: #d1d5db;
      stroke-width: 1;
    }
    .line {
      fill: none;
      stroke-width: 2;
      stroke-linejoin: round;
      stroke-linecap: round;
    }
    .band {
      opacity: 0.18;
    }
    figcaption {
      display: flex;
      justify-content: space-between;
      margin-top: 0.35rem;
      color: #6b7280;
      font-size: 0.75rem;
    }
  `,
})
export class SeriesChartComponent {
  readonly points = input.required<ChartPoint[]>();
  readonly series = input.required<ChartSeries[]>();
  readonly band = input<ChartBand | null>(null);
  readonly ariaLabel = input.required<string>();
  /** Rótulo do eixo X, ex: "10 anos". */
  readonly xLabel = input<string>('');

  protected readonly width = WIDTH;
  protected readonly height = HEIGHT;
  protected readonly padding = PADDING;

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

  protected readonly bandPath = computed(() => {
    const band = this.band();
    if (!band) return null;
    const upper = this.coordinates(band.upperKey);
    const lower = this.coordinates(band.lowerKey).reverse();
    if (upper.length === 0) return null;
    const to = (p: { x: number; y: number }) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
    return `M${upper.map(to).join(' L')} L${lower.map(to).join(' L')} Z`;
  });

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
