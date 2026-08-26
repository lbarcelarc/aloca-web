import {
  AfterViewInit,
  DestroyRef,
  Directive,
  ElementRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NgControl } from '@angular/forms';

let sequence = 0;

/**
 * O que um campo inválido precisa DIZER, e não só mostrar.
 *
 * Medido antes de existir, no formulário de lançamento: 0 de 9 campos com
 * `aria-invalid`, 0 com `aria-describedby` (três tinham dica VISÍVEL, que o
 * leitor de tela não recebia), e o campo inválido com a borda idêntica à do
 * campo válido — `rgb(59,66,80)` nos dois. Quem não enxerga a mensagem
 * vermelha 32px abaixo do campo não tinha nada.
 *
 * A diretiva casa com `[formControlName]`, então vale para todo controle
 * reativo do app sem que nenhum formulário precise repetir a regra. Cada
 * componente standalone ainda precisa IMPORTÁ-LA — é o preço do standalone,
 * e é uma linha por formulário contra a regra escrita treze vezes.
 *
 * ---
 * POR QUE `events` E NÃO `computed`
 *
 * `FormControl` não é signal: um `computed` que lê `.invalid`/`.touched`
 * calcula uma vez e congela — a armadilha que já deixou Ajustes › Contas sem
 * revelar os campos do cartão. O estado vem do fluxo `control.events`, que
 * emite mudança de status E de `touched`; `statusChanges` sozinho não emite
 * quando o `markAllAsTouched()` do submit acontece sem mudar a validade, que
 * é exatamente o momento em que o erro precisa aparecer.
 */
@Directive({
  selector: '[formControlName],[formControl]',
  host: {
    '[attr.aria-invalid]': 'invalid() ? "true" : null',
    '[class.is-invalid]': 'invalid()',
    '[attr.aria-describedby]': 'describedBy()',
  },
})
export class ControlA11yDirective implements OnInit, AfterViewInit {
  private readonly ngControl = inject(NgControl, { self: true });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  private readonly state = signal(0);
  private readonly described = signal('');

  /**
   * Inválido E já tocado. Sem o `touched`, todo campo obrigatório nasceria
   * marcado como erro num formulário que a pessoa ainda não preencheu.
   */
  protected readonly invalid = computed(() => {
    this.state();
    const control = this.ngControl.control;
    return !!control && control.invalid && control.touched;
  });

  protected readonly describedBy = computed(() => this.described() || null);

  /**
   * A assinatura mora no `ngOnInit`, e não no construtor: `formControlName` só
   * resolve o `control` depois do primeiro `ngOnChanges` da diretiva do
   * Angular. No construtor `ngControl.control` ainda é `null`, a assinatura
   * nunca acontecia e o `aria-invalid` não aparecia depois do submit — com
   * build verde e a classe funcionando por dentro.
   */
  ngOnInit(): void {
    const events = this.ngControl.control?.events;
    if (!events) return;
    const subscription = events.subscribe(() => this.state.update((n) => n + 1));
    this.destroyRef.onDestroy(() => subscription.unsubscribe());
  }

  ngAfterViewInit(): void {
    this.syncDescribedBy();

    /**
     * A ligação é refeita quando o campo MUDA DE CONTEÚDO, e quem avisa isso é
     * o DOM — não a detecção de mudanças.
     *
     * A primeira tentativa foi um `effect` reagindo ao estado do controle, e
     * ela não funcionou: o efeito roda numa ordem que não garante que o `@if`
     * da mensagem local já tenha materializado o elemento. O observador não
     * tem esse problema — ele dispara DEPOIS de o nó existir, que é
     * exatamente a condição necessária.
     */
    const field = this.host.nativeElement.closest('.ui-field');
    if (!field) return;
    const observer = new MutationObserver(() => this.syncDescribedBy());
    observer.observe(field, { childList: true, subtree: true, characterData: true });
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  /**
   * Liga a dica e as mensagens que JÁ EXISTEM na tela ao controle.
   *
   * O texto não é criado aqui: ele está no template, visível, desde sempre —
   * o que faltava era a ligação programática. Por isso a busca é pelo DOM do
   * campo, e não por mais um parâmetro em cada formulário.
   *
   * ---
   * POR QUE ISSO É REFEITO A CADA MUDANÇA, E NÃO SÓ NO `ngAfterViewInit`
   *
   * Um campo tem DOIS `app-field-errors`: o de validação local, dentro de um
   * `@if` que só existe depois de a pessoa tocar no campo, e o das mensagens
   * que a API devolve, sempre presente e quase sempre vazio. Fixando os ids
   * uma vez só, o `aria-describedby` apontava para o segundo — medido na
   * tela: `describedby` resolvia, e o texto descrito vinha VAZIO. A ligação
   * existia e não entregava nada.
   *
   * Só entram elementos COM texto: descrever um campo com um contêiner vazio
   * faz o leitor anunciar o nome e cair no silêncio.
   */
  private syncDescribedBy(): void {
    const field = this.host.nativeElement.closest('.ui-field');
    if (!field) return;

    const ids: string[] = [];
    for (const element of field.querySelectorAll('.hint, app-field-errors')) {
      if (!element.textContent?.trim()) continue;
      if (!element.id) element.id = `campo-a11y-${++sequence}`;
      ids.push(element.id);
    }
    // Só escreve quando muda: `syncDescribedBy` altera atributos (`id`), o que
    // gera mutação, que chamaria `syncDescribedBy` de novo. Comparar antes é o
    // que faz a sequência convergir em vez de girar.
    const next = ids.join(' ');
    if (next !== this.described()) this.described.set(next);
  }
}
