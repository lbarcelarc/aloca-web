import { Directive, computed, input } from '@angular/core';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

/**
 * Botão como DIRETIVA, não componente.
 *
 * Aplicada em `<button>` ou `<a>` nativos, ela só acrescenta classes: não
 * envolve nada num elemento extra e não reimplementa comportamento que o
 * navegador já dá de graça — foco, `disabled`, Enter/Espaço, navegação de
 * link, menu de contexto. Um `<app-button>` teria que repassar tudo isso à
 * mão, e é onde esse tipo de componente costuma falhar em acessibilidade.
 */
@Directive({
  selector: '[appButton]',
  host: {
    '[class]': 'classes()',
    '[attr.aria-busy]': 'loading() ? "true" : null',
  },
})
export class ButtonDirective {
  readonly variant = input<ButtonVariant>('primary', { alias: 'appButton' });
  readonly size = input<ButtonSize>('md');
  /** Deixa o rótulo em espera; quem chama continua responsável pelo disabled. */
  readonly loading = input(false);

  protected readonly classes = computed(() =>
    ['ui-button', `is-${this.variant() || 'primary'}`, `is-${this.size()}`].join(' '),
  );
}
