import { Directive, ElementRef, inject } from '@angular/core';

/**
 * Submeter um formulário inválido leva o foco ao primeiro campo com problema.
 *
 * Medido antes: o foco ficava no botão "Salvar", e as quatro mensagens
 * apareciam fora do campo de visão de quem usa teclado ou leitor de tela —
 * o formulário simplesmente não fazia nada de perceptível. Num diálogo de
 * nove campos, "não fez nada" e "recusou" são indistinguíveis.
 *
 * O `setTimeout` não é adorno: o `submit` do `FormGroupDirective` é quem
 * dispara o `ngSubmit` do componente, e é lá dentro que o
 * `markAllAsTouched()` acontece. Focar antes disso encontraria o formulário
 * ainda intocado, com `ng-invalid` em campos que ainda não deviam gritar.
 */
@Directive({
  selector: 'form[formGroup]',
  host: { '(submit)': 'focusFirstInvalid()' },
})
export class FormA11yDirective {
  private readonly host = inject<ElementRef<HTMLFormElement>>(ElementRef);

  protected focusFirstInvalid(): void {
    setTimeout(() => {
      const form = this.host.nativeElement;
      const invalid = form.querySelector<HTMLElement>(
        'input.ng-invalid, select.ng-invalid, textarea.ng-invalid',
      );
      if (!invalid || invalid.matches(':disabled')) return;
      invalid.focus({ preventScroll: true });
      // Opcional de propósito: `focus` é o que importa e existe em qualquer
      // ambiente; `scrollIntoView` não existe no jsdom, e derrubar o teste de
      // um formulário por causa da rolagem seria trocar o essencial pelo
      // acessório.
      invalid.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    });
  }
}
