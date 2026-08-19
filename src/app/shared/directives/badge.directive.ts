import { Directive, computed, input } from '@angular/core';

export type BadgeTone = 'neutral' | 'primary' | 'positive' | 'negative' | 'warning';

/** Selo. Diretiva pelo mesmo motivo do botão: sem elemento extra. */
@Directive({
  selector: '[appBadge]',
  host: { '[class]': 'classes()' },
})
export class BadgeDirective {
  readonly tone = input<BadgeTone>('neutral', { alias: 'appBadge' });

  protected readonly classes = computed(() => `ui-badge is-${this.tone() || 'neutral'}`);
}
