import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { CardComponent } from './card.component';

/**
 * O CARTÃO NÃO TINHA SPEC, e o efeito era peculiar: `.ui-card` nunca era
 * varrido por guarda nenhuma. Nos specs das telas ele é isento por construção
 * (mora em outro componente), e spec próprio não existia — então a única
 * superfície do app que PODE ter fundo, raio e acolchoamento era também a
 * única que ninguém olhava.
 *
 * Isto não é um paradoxo a resolver: o cartão É a superfície, e a guarda
 * existe para achar quem NÃO é ele. O que faltava era afirmar o contrato dele
 * — que os três tons existem, que só um está ativo por vez, e que `flush` tira
 * o acolchoamento sem tirar a caixa.
 */
@Component({
  standalone: true,
  imports: [CardComponent],
  template: `<app-card [title]="t" [tone]="tone" [flush]="flush">corpo</app-card>`,
})
class Host {
  t = '';
  tone: 'default' | 'primary' | 'empty' = 'default';
  flush = false;
}

function render(patch: Partial<Host> = {}): HTMLElement {
  const f = TestBed.createComponent(Host);
  Object.assign(f.componentInstance, patch);
  f.detectChanges();
  return f.nativeElement as HTMLElement;
}

describe('CardComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({}));

  const card = (el: HTMLElement) => el.querySelector('section.ui-card') as HTMLElement;

  it('é sempre uma superfície, com ou sem título', () => {
    expect(card(render())).not.toBeNull();
    expect(card(render()).querySelector('.ui-card-header')).toBeNull();
    expect(card(render({ t: 'Título' })).querySelector('.ui-card-header h2')?.textContent).toBe(
      'Título',
    );
  });

  it('OS TRÊS TONS SÃO EXCLUDENTES: um cartão não é primário E vazio', () => {
    const classes = (tone: 'default' | 'primary' | 'empty') =>
      Array.from(card(render({ tone })).classList);

    expect(classes('default')).not.toContain('is-primary');
    expect(classes('default')).not.toContain('is-empty');
    expect(classes('primary')).toContain('is-primary');
    expect(classes('primary')).not.toContain('is-empty');
    expect(classes('empty')).toContain('is-empty');
    expect(classes('empty')).not.toContain('is-primary');
  });

  it('`flush` tira o acolchoamento e NÃO tira a caixa', () => {
    // Cartão que contém tabela de ponta a ponta continua sendo cartão.
    const el = card(render({ flush: true }));
    expect(el.classList).toContain('is-flush');
    expect(el.classList).toContain('ui-card');
  });

  it('o tom `empty` é o do estado vazio — a caixa que `.ui-empty` desenhava', () => {
    expect(getComputedStyle(card(render({ tone: 'empty' }))).borderStyle).toBe('dashed');
  });
});
