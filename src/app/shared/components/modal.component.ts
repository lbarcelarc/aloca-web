import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  inject,
  input,
  output,
} from '@angular/core';

/**
 * Diálogo modal.
 *
 * Prende o foco dentro do diálogo e o devolve ao elemento que o abriu. Sem
 * isso, o Tab escapa para a página atrás — que está inerte para o mouse mas
 * não para o teclado —, e quem navega por teclado ou leitor de tela fica
 * preso num limbo.
 *
 * ---
 * O FUNDO FICA `inert`, E ISSO NÃO É REDUNDÂNCIA DO CICLO DE TAB
 *
 * O ciclo de Tab (`trap`) cobre o teclado, e cobre bem. O que ele não cobre:
 *
 * - **Rolagem.** Sem trava, rolar dentro do diálogo continua rolando a página
 *   atrás quando o conteúdo do diálogo acaba, e a tela de trás se move debaixo
 *   de um diálogo que não se moveu.
 * - **Foco que não vem de Tab.** Clique do mouse, `.focus()` de outro
 *   componente, busca do navegador (⌘F) e o cursor virtual do leitor de tela
 *   entram no fundo sem passar pelo `keydown` — e o ciclo de Tab não é
 *   consultado em nenhum desses caminhos.
 * - **`aria-modal` sozinho não basta.** Ele instrui o leitor de tela a ignorar
 *   o resto, e é bem suportado, mas não impede foco real nem clique; `inert`
 *   remove os dois de verdade, na árvore.
 *
 * `inert` é aplicado ao IRMÃO que hospeda a aplicação, nunca a um ancestral
 * do próprio diálogo — o `app-modal` é filho da tela que o abriu, então
 * marcar o ancestral apagaria o diálogo junto.
 */
@Component({
  selector: 'app-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './modal.component.html',
  styleUrl: './modal.component.scss',
  host: {
    '(document:keydown.escape)': 'dismiss.emit()',
    '(document:keydown.tab)': 'trap($event)',
    /**
     * `keydown.tab` do Angular casa APENAS com Tab sem modificador: a sintaxe
     * de pseudo-evento compara o conjunto inteiro de modificadores. Sem esta
     * segunda linha, o ramo de shift+Tab do `trap` existia e nunca era
     * chamado — o foco escapava do diálogo pelo começo, e só por ali.
     *
     * Não foi teste de navegador que pegou: com o foco no meio de um
     * formulário longo, oito shift+Tabs andam para trás sem alcançar a
     * primeira borda, e a volta nunca é exercitada.
     */
    '(document:keydown.shift.tab)': 'trap($event)',
  },
})
export class ModalComponent implements AfterViewInit, OnDestroy {
  readonly title = input.required<string>();
  readonly size = input<'sm' | 'md'>('sm');
  readonly dismiss = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly opener = document?.activeElement as HTMLElement | null;
  /** O que foi marcado como inerte, para desmarcar exatamente isso. */
  private inerted: HTMLElement[] = [];
  private scrollLocked = false;

  ngAfterViewInit(): void {
    this.focusable()[0]?.focus();
    this.deactivateBackground();
  }

  ngOnDestroy(): void {
    this.reactivateBackground();
    this.opener?.focus?.();
  }

  /**
   * Torna o fundo inerte e trava a rolagem da página.
   *
   * O diálogo é DESCENDENTE da tela que o abriu, não irmão dela: marcar um
   * ancestral apagaria o próprio diálogo junto. Por isso a varredura sobe a
   * árvore e, em cada nível, marca só os IRMÃOS do caminho — o caminho fica
   * ativo, todo o resto sai da árvore de acessibilidade e do foco.
   *
   * Guardamos o que foi marcado em vez de varrer de novo ao fechar: com dois
   * diálogos abertos em sequência, um não pode desmarcar o que o outro
   * marcou, nem devolver ao fundo um `inert` que já era dele antes.
   */
  private deactivateBackground(): void {
    let node: HTMLElement = this.host.nativeElement;
    while (node.parentElement && node !== document.body) {
      for (const sibling of Array.from(node.parentElement.children)) {
        if (!(sibling instanceof HTMLElement) || sibling === node) continue;
        // ATRIBUTO, não a propriedade `.inert`: são equivalentes no
        // navegador, mas a propriedade é IDL e o jsdom não a implementa —
        // atribuí-la lá cria um campo JS solto, sem atributo e sem efeito.
        // Seria um `inert` que passa no teste e não existe na página, ou o
        // contrário: teste que não consegue ver o que a tela faz.
        if (sibling.hasAttribute('inert')) continue;
        sibling.setAttribute('inert', '');
        this.inerted.push(sibling);
      }
      node = node.parentElement;
    }

    if (!document.body.style.overflow) {
      document.body.style.overflow = 'hidden';
      this.scrollLocked = true;
    }
  }

  private reactivateBackground(): void {
    for (const element of this.inerted) element.removeAttribute('inert');
    this.inerted = [];
    if (this.scrollLocked) {
      document.body.style.overflow = '';
      this.scrollLocked = false;
    }
  }

  /** Ciclo do Tab dentro do diálogo. */
  protected trap(event: Event): void {
    const key = event as KeyboardEvent;
    const items = this.focusable();
    if (items.length === 0) return;

    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;

    if (key.shiftKey && active === first) {
      key.preventDefault();
      last.focus();
    } else if (!key.shiftKey && active === last) {
      key.preventDefault();
      first.focus();
    }
  }

  private focusable(): HTMLElement[] {
    return [
      ...this.host.nativeElement.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((element) => element.offsetParent !== null || element.tagName === 'BUTTON');
  }
}
