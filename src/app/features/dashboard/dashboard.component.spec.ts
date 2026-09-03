import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { lerScss } from '../../shared/testing/scss-sources';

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

  /**
   * A ORDEM DE LEITURA, e ela migrou de escopo.
   *
   * Este teste vivia em `balance-block.component.spec` comparando `.basis` com
   * `.cards` dentro do MESMO componente. Com a fatura virando card próprio,
   * os dois passaram a viver em componentes diferentes e a ordem virou
   * responsabilidade DESTA tela — que é onde a grade de duas colunas decide.
   *
   * A asserção é sobre o DOM, não sobre a coluna: é a ordem do DOM que o
   * teclado e o leitor de tela seguem, e é ela que vale quando as colunas
   * empilham no estreito.
   */
  it('a ordem de leitura é saldo → fatura → mês → para onde foi → atenção', () => {
    const blocos = [
      ...raiz.querySelectorAll(
        'app-balance-block, app-month-block, app-invoice-block, app-spending-block, app-attention-block, app-start-block',
      ),
    ].map((el) => el.tagName.toLowerCase());

    expect(blocos[0]).toBe('app-balance-block');
    // A FATURA VEM LOGO DEPOIS DO SALDO, e não é arrumação de coluna: é a
    // vizinhança a que o `@switch` da dívida se refere quando diz "por isso é
    // maior que a fatura". Medido: com ela na outra coluna, a esquerda ficava
    // com 271px contra 753px da direita.
    expect(blocos[1]).toBe('app-invoice-block');
    expect(blocos[2]).toBe('app-month-block');
    // ⚠️ "PARA ONDE FOI" VEM LOGO DEPOIS DO MÊS, e a vizinhança é semântica
    // antes de ser de layout: o bloco do mês dá receitas, despesas e saldo, e
    // este DECOMPÕE a despesa dele. Eram o total e a sua abertura em colunas
    // opostas.
    expect(blocos[3]).toBe('app-spending-block');
  });

  /**
   * ⚠️ O EQUILÍBRIO DAS COLUNAS É REGRESSÃO CONHECIDA, e a decisão foi
   * MEDIDA — três vezes, com o conteúdo de cada momento.
   *
   * | quando                                    | esquerda | direita | razão |
   * | ----------------------------------------- | -------- | ------- | ----- |
   * | 02/09, sem "Para onde foi"                | 567      | 457     | 1,24  |
   * | 03/09, com ele e com a barra de limite    | 1286     | 432     | 2,98  |
   * | só o card de fatura em duas colunas       | 1146     | 432     | 2,65  |
   * | + "Para onde foi" para a direita          | **718**  | **860** | 1,20  |
   *
   * As duas mudanças foram necessárias: o card de fatura sozinho tirou 140px
   * e deixou a razão em 2,65, longe do que havia antes. A decisão de 02/09
   * (fatura à esquerda) NÃO foi desfeita — ela continua de pé, e o que mudou
   * de coluna foi o bloco que não existia quando ela foi tomada.
   *
   * Este teste não mede altura: o TestBed não carrega a folha global, então o
   * layout não é observável aqui. Ele guarda a ESTRUTURA que a medição
   * escolheu — qual bloco em qual coluna —, que é o que uma edição futura
   * desfaria sem perceber.
   */
  it('a coluna do saldo tem dois cards e a do mês tem três', () => {
    const colunas = [...raiz.querySelectorAll('.grid > .col')];
    expect(colunas).toHaveLength(2);

    const nomes = (i: number) =>
      [...colunas[i].children].map((el) => el.tagName.toLowerCase());

    expect(nomes(0)).toEqual(['app-balance-block', 'app-invoice-block']);
    expect(nomes(1)).toContain('app-month-block');
    expect(nomes(1)).toContain('app-spending-block');
  });

  /**
   * TESTE PELO NEGATIVO: a grade não pode inverter a leitura.
   *
   * `order` ou `grid-row`/`grid-column` explícitos poriam a coluna da direita
   * antes no VISUAL sem mexer no DOM — e aí o teste de ordem acima passaria
   * enquanto a tela diria outra coisa, que é o pior desfecho possível para uma
   * asserção de ordem.
   *
   * ⚠️ A leitura é da FONTE, não do DOM. A primeira versão media
   * `getComputedStyle(col).order` e esperava `'0'`: o jsdom devolve **string
   * vazia** para propriedade não declarada, então ela passava sem olhar para
   * nada. É a mesma armadilha do `:host`, já registrada.
   */
  it('a grade não reordena visualmente o que o DOM ordena', async () => {
    const fontes = await lerScss();
    const css = fontes['app/features/dashboard/dashboard.component.scss'];
    expect(css).toBeDefined();
    expect(css).not.toMatch(/^\s*order\s*:/m);
    expect(css).not.toMatch(/grid-(row|column|area)\s*:/);
  });
});
