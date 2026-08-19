import { Directive, computed, input } from '@angular/core';

export type BadgeTone =
  | 'neutral'
  | 'primary'
  | 'positive'
  | 'negative'
  | 'warning'
  /** Paleta categórica das classes de ativo — ver `_tokens.scss`. */
  | 'acao'
  | 'bdr'
  | 'cripto'
  | 'renda-fixa';

/** Selo. Diretiva pelo mesmo motivo do botão: sem elemento extra. */
@Directive({
  selector: '[appBadge]',
  host: { '[class]': 'classes()' },
})
export class BadgeDirective {
  /** `<span appBadge>` sem valor chega vazio; o transform cai em neutro. */
  readonly tone = input<BadgeTone, BadgeTone | ''>('neutral', {
    alias: 'appBadge',
    transform: (value) => value || 'neutral',
  });

  protected readonly classes = computed(() => `ui-badge is-${this.tone()}`);
}
