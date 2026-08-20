import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { GLOSSARY, GlossaryKey } from '../glossary/glossary';

let sequence = 0;

/**
 * Termo do assunto com a definição a um clique — o único mecanismo de ajuda
 * contextual do app.
 *
 * A escolha da forma: não é tooltip de hover (morre no toque e no teclado),
 * não é modal (tira a pessoa de onde ela está) e não é página de glossário
 * (obriga a sair e voltar). É um *disclosure* inline: o termo é um botão
 * dentro da própria frase, e a definição abre embaixo dele.
 *
 * Acessibilidade, e por que assim:
 *
 * - A definição fica SEMPRE no DOM e é só escondida visualmente quando
 *   fechada. Assim o `aria-describedby` do botão sempre resolve, e quem usa
 *   leitor de tela ouve o termo já com a explicação, sem precisar abrir nada.
 *   `hidden` faria o oposto: tiraria o elemento da árvore de acessibilidade e
 *   deixaria a referência pendurada.
 * - O foco NÃO entra no balão. Definição é conteúdo, não tarefa: prender o
 *   foco ali obrigaria a pessoa a sair de uma armadilha que ela não pediu.
 *   Esc fecha, clique fora fecha, Tab segue a leitura.
 * - `role="note"`: é comentário sobre o texto ao lado, não diálogo.
 */
@Component({
  selector: 'app-termo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './term.component.html',
  styleUrl: './term.component.scss',
  host: {
    class: 'ui-term',
    '(document:keydown.escape)': 'close()',
    '(document:click)': 'clickOutside($event)',
  },
})
export class TermComponent {
  /** Chave do glossário. Errar a chave é erro de compilação, não de runtime. */
  readonly key = input.required<GlossaryKey>();
  /**
   * Texto exibido, quando a frase pede outra flexão ("a custódia", "os
   * aportes"). A definição é a mesma; muda só a palavra na frase.
   */
  readonly label = input('');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly id = `termo-${++sequence}`;
  protected readonly open = signal(false);

  protected readonly entry = computed(() => GLOSSARY[this.key()]);
  protected readonly text = computed(() => this.label() || this.entry().term);

  protected toggle(): void {
    this.open.update((open) => !open);
  }

  protected close(): void {
    if (this.open()) this.open.set(false);
  }

  protected clickOutside(event: Event): void {
    if (!this.open()) return;
    if (!this.host.nativeElement.contains(event.target as Node)) this.close();
  }
}
