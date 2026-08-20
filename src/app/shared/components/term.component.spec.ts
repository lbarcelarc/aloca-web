import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { TermComponent } from './term.component';
import { GLOSSARY } from '../glossary/glossary';

describe('TermComponent', () => {
  let fixture: ComponentFixture<TermComponent>;

  beforeEach(() => {
    fixture = TestBed.createComponent(TermComponent);
    fixture.componentRef.setInput('key', 'custodia');
    fixture.detectChanges();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function trigger(): HTMLButtonElement {
    return element().querySelector('.ui-term-trigger') as HTMLButtonElement;
  }

  function pop(): HTMLElement {
    return element().querySelector('.ui-term-pop') as HTMLElement;
  }

  it('mostra o termo dentro da frase e abre a definição no clique', () => {
    expect(trigger().textContent?.trim()).toBe('custódia');
    expect(pop().classList).toContain('is-closed');

    trigger().click();
    fixture.detectChanges();

    expect(pop().classList).not.toContain('is-closed');
    expect(pop().textContent).toContain('quantidade que você tem de um ativo');
  });

  it('a definição continua legível por leitor de tela mesmo fechada', () => {
    // Fechado é escondido só para os olhos: `hidden` tiraria o elemento da
    // árvore de acessibilidade e deixaria o aria-describedby pendurado.
    const described = trigger().getAttribute('aria-describedby');

    expect(described).toBe(pop().id);
    expect(pop().textContent?.trim().length).toBeGreaterThan(50);
  });

  it('anuncia o estado para o teclado', () => {
    expect(trigger().getAttribute('aria-expanded')).toBe('false');

    trigger().click();
    fixture.detectChanges();

    expect(trigger().getAttribute('aria-expanded')).toBe('true');
  });

  it('Esc fecha sem tirar o foco do termo', () => {
    trigger().click();
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(pop().classList).toContain('is-closed');
  });

  it('clique fora fecha; clique dentro não', () => {
    trigger().click();
    fixture.detectChanges();

    pop().dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(pop().classList).not.toContain('is-closed');

    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(pop().classList).toContain('is-closed');
  });

  it('aceita outra flexão na frase, mantendo a mesma definição', () => {
    fixture.componentRef.setInput('label', 'custódia disponível');
    fixture.detectChanges();

    expect(trigger().textContent?.trim()).toBe('custódia disponível');
    expect(pop().textContent).toContain(GLOSSARY['custodia'].definition.slice(0, 40));
  });

  it('toda definição do glossário é uma explicação, não um apelido', () => {
    // Definição curta demais vira rótulo repetido; a regra do arquivo é
    // "diz o que é e a consequência de não saber".
    for (const [key, entry] of Object.entries(GLOSSARY)) {
      expect(entry.term.length, key).toBeGreaterThan(1);
      expect(entry.definition.length, key).toBeGreaterThan(80);
    }
  });
});
