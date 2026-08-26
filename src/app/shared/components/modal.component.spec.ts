import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { ModalComponent } from './modal.component';

/**
 * O diálogo aberto DENTRO de uma tela, que é como ele aparece no app: o
 * `app-modal` é descendente da tela que o abriu, nunca irmão dela. A
 * distinção é o que decide o algoritmo do `inert` — marcar um ancestral
 * apagaria o próprio diálogo.
 */
@Component({
  standalone: true,
  imports: [ModalComponent],
  template: `
    <div class="fundo">
      <button id="atras">Atrás</button>
      @if (aberto()) {
        <app-modal title="Nova aplicação" (dismiss)="aberto.set(false)">
          <button id="dentro">Dentro</button>
        </app-modal>
      }
    </div>
    <div id="irmao-do-topo">irmão</div>
  `,
})
class HostComponent {
  readonly aberto = signal(true);
}

describe('ModalComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    fixture = TestBed.createComponent(HostComponent);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  it('tem nome acessível e papel de diálogo', () => {
    const card = element.querySelector('[role="dialog"]')!;

    expect(card.getAttribute('aria-modal')).toBe('true');
    // O nome vem do título; sem ele o leitor anuncia "diálogo" e nada mais.
    expect(card.getAttribute('aria-label')).toBe('Nova aplicação');
  });

  /**
   * Pelo negativo, e é o ponto do `inert`: o que está atrás precisa sair da
   * árvore — mas o diálogo e o caminho até ele NÃO podem sair junto.
   */
  it('torna o fundo inerte sem atingir o próprio diálogo', () => {
    expect(element.querySelector('#atras')!.closest('[inert]')).not.toBeNull();
    expect(element.querySelector('#irmao-do-topo')!.hasAttribute('inert')).toBe(true);

    const dialogo = element.querySelector('app-modal')!;
    expect(dialogo.hasAttribute('inert')).toBe(false);
    expect(dialogo.closest('[inert]')).toBeNull();
    expect(element.querySelector('#dentro')!.closest('[inert]')).toBeNull();
  });

  it('trava a rolagem da página enquanto está aberto', () => {
    expect(document.body.style.overflow).toBe('hidden');
  });

  it('devolve o fundo ao fechar', () => {
    fixture.componentInstance.aberto.set(false);
    fixture.detectChanges();

    expect(element.querySelector('#atras')!.closest('[inert]')).toBeNull();
    expect(element.querySelector('#irmao-do-topo')!.hasAttribute('inert')).toBe(false);
    expect(document.body.style.overflow).toBe('');
  });

  it('leva o foco para dentro ao abrir', () => {
    expect(element.querySelector('app-modal')!.contains(document.activeElement)).toBe(true);
  });

  /**
   * O QUE O CICLO DE TAB FAZ, e o que o jsdom não faz.
   *
   * O jsdom não implementa navegação por Tab: a tecla não move foco sozinha.
   * Um teste que só dispara Tab e confere "continua dentro" passa mesmo com o
   * ciclo inteiro removido — foi o que a mutação mostrou, e por isso ele foi
   * reescrito. O que dá para verificar aqui é a VOLTA, que é ação do próprio
   * ciclo: chegando na ponta, ele chama `focus()` na outra ponta.
   *
   * A travessia de verdade (20 Tabs sem sair) foi verificada no navegador,
   * onde a tecla move foco.
   */
  it('Tab no último elemento volta para o primeiro', () => {
    const dialogo = element.querySelector('app-modal')!;
    const focaveis = [...dialogo.querySelectorAll<HTMLElement>('button')];
    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];
    expect(primeiro).not.toBe(ultimo);

    ultimo.focus();
    ultimo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    fixture.detectChanges();

    expect(document.activeElement).toBe(primeiro);
  });

  it('shift+Tab no primeiro elemento volta para o último', () => {
    const dialogo = element.querySelector('app-modal')!;
    const focaveis = [...dialogo.querySelectorAll<HTMLElement>('button')];
    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];

    primeiro.focus();
    primeiro.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }),
    );
    fixture.detectChanges();

    expect(document.activeElement).toBe(ultimo);
  });
});
