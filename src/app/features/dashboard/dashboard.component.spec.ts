import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { DashboardComponent } from './dashboard.component';

/**
 * A TESE DA INÍCIO É UM NÚMERO, NÃO UMA SAUDAÇÃO.
 *
 * "Olá, Lucas" ocupava a linha mais alta da tela — a posição de tese — e não
 * carregava informação: medido na produção, custava 71px até o primeiro dado,
 * 10,7% da primeira tela num telefone, e era o único `<h1>` das cinco telas
 * que não dizia do que a tela trata.
 *
 * Os dois testes abaixo são pelo NEGATIVO nas duas pontas: a saudação não pode
 * voltar, e o `<h1>` não pode sumir junto com ela — sem título a página perde
 * o ponto de entrada de quem navega por cabeçalho.
 */
describe('DashboardComponent', () => {
  let raiz: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(DashboardComponent);
    fixture.detectChanges();
    // Os blocos ficam carregando de propósito: o cabeçalho da tela não pode
    // depender de dado nenhum ter chegado.
    TestBed.inject(HttpTestingController);
    raiz = fixture.nativeElement as HTMLElement;
  });

  it('TESTE PELO NEGATIVO: nenhuma saudação na tela', () => {
    expect(raiz.textContent).not.toContain('Olá');
    expect(raiz.textContent).not.toContain('bem-vindo');
  });

  it('a tela continua tendo UM título, e ele nomeia a tela', () => {
    const titulos = raiz.querySelectorAll('h1');

    expect(titulos.length).toBe(1);
    expect(titulos[0].textContent?.trim()).toBe('Início');
  });

  it('o título não ocupa espaço: quem rotula o número é o carimbo dele', () => {
    const h1 = raiz.querySelector('h1') as HTMLElement;

    expect(h1.classList.contains('visually-hidden')).toBe(true);
  });

  it('o primeiro bloco da tela é o saldo — é ele que responde a pergunta diária', () => {
    const blocos = [...raiz.querySelectorAll('app-balance-block, app-month-block')];

    expect(blocos[0]?.tagName.toLowerCase()).toBe('app-balance-block');
  });

  /**
   * O PATRIMÔNIO SAIU DAQUI, e não é economia de espaço: é endereço.
   *
   * Ele estava na Início porque não estava em lugar nenhum — Investimentos, a
   * tela cujo assunto ele é, não tinha número de topo. Agora tem, e o card
   * inteiro foi junto: legenda por classe e aviso de cobertura incluídos,
   * porque o aviso qualifica o número e a regra da casa é que o qualificador
   * viaja com o valor.
   *
   * Medido antes de mover: o card tinha 627px num telefone de 667 — mais que
   * os outros três somados (609px) — e empurrava mês e atenção para fora da
   * primeira tela.
   */
  it('o patrimônio não mora mais na Início — o assunto dela é o caixa', () => {
    expect(raiz.querySelector('app-patrimony-total')).toBeNull();
    expect(raiz.textContent).not.toContain('Patrimônio');
  });
});
