import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * A marca, desenhada INLINE — nunca `<img>`.
 *
 * O motivo é o tema. Dentro de `<img>`, o SVG é um documento isolado: as
 * custom properties da página não atravessam, e o arquivo cairia no fallback
 * embutido (`#1B2A4A`). No tema escuro isso dá 1.33:1 contra a página — a
 * palavra some. Inline, as faixas leem `--brand-*` e invertem junto com o
 * resto.
 *
 * `width`/`height` saem explícitos no próprio `<svg>`, então não há layout
 * shift: o espaço é reservado antes de qualquer pintura, igual ao que um
 * `<img>` dimensionado faria.
 *
 * A PALAVRA É GEORGIA, por decisão registrada. O lockup original pedia
 * Instrument Serif, que não está embarcada no projeto — e uma família não
 * embarcada troca de desenho em cada máquina. Entre embarcar mais um arquivo
 * no caminho crítico por cinco glifos e assumir uma serifada que existe em
 * todo sistema, ficou a segunda. Ver `docs/aloca-marca.html`.
 *
 * As proporções das faixas (20/34/48 de largura) não mudam com o tamanho:
 * quem escala é o `viewBox`.
 */
@Component({
  selector: 'app-brand-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './brand-logo.component.html',
  styleUrl: './brand-logo.component.scss',
})
export class BrandLogoComponent {
  /** `mark` é só o símbolo; `lockup` traz a palavra ao lado. */
  readonly variant = input<'mark' | 'lockup'>('mark');

  /** Altura desenhada, em px. A largura sai da proporção do viewBox. */
  readonly height = input(32);

  /**
   * O símbolo sozinho já é a marca em contexto onde o nome está escrito ao
   * lado (o cabeçalho tem o nome na aba do navegador e no título da página).
   * Quando ele é a única ocorrência, o rótulo acessível precisa dizer "Aloca".
   */
  readonly label = input('Aloca');

  protected readonly lockup = computed(() => this.variant() === 'lockup');
  protected readonly box = computed(() => (this.lockup() ? '0 0 240 64' : '0 0 64 64'));
  protected readonly width = computed(() =>
    Math.round(this.height() * (this.lockup() ? 240 / 64 : 1)),
  );
}
