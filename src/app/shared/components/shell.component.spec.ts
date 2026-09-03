import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, it, expect } from 'vitest';
import { ShellComponent, navAtivo } from './shell.component';

/**
 * QUAL DESTINO ESTÁ MARCADO.
 *
 * Faturas subiu a destino nesta rodada e o caminho dela é FILHO de
 * `/lancamentos`. `routerLinkActive` casa por prefixo e não sabe excluir um
 * ramo, então os dois acendiam juntos — a barra dizendo que você está em dois
 * lugares. Daí o predicado explícito.
 *
 * Estes testes são de função pura porque é a função que decide.
 *
 * ⚠️ O docblock dizia que o DOM da casca era exercitado em
 * `settings.component.spec` — e NÃO ERA, por spec nenhum. A casca nunca teve
 * teste de DOM, e a afirmação sobreviveu porque ninguém a conferiu. Achado em
 * 02/09/2026 ao mover a navegação para o cabeçalho. O describe do DOM está no
 * fim deste arquivo.
 */
const ITENS = [
  { path: '/inicio', label: 'Início', exact: true },
  { path: '/lancamentos', label: 'Lançamentos', short: 'Lanç.' },
  { path: '/lancamentos/faturas', label: 'Faturas', exact: true },
  { path: '/investimentos', label: 'Investimentos', short: 'Invest.' },
  { path: '/fiscal', label: 'Fiscal' },
];

const ativos = (url: string) =>
  ITENS.filter((item) => navAtivo(item, url, ITENS)).map((item) => item.label);

describe('navAtivo', () => {
  it('EXATAMENTE UM destino marcado, em toda rota da casca', () => {
    // É a propriedade que importa, e é ela que estava quebrada.
    for (const url of [
      '/inicio',
      '/lancamentos',
      '/lancamentos/faturas',
      '/lancamentos/orcamento',
      '/investimentos',
      '/investimentos/renda-fixa',
      '/investimentos/operacoes/nova',
      '/fiscal',
    ]) {
      expect(ativos(url), url).toHaveLength(1);
    }
  });

  it('dentro de Faturas, Lançamentos NÃO acende — era o defeito', () => {
    expect(ativos('/lancamentos/faturas')).toEqual(['Faturas']);
  });

  it('nas outras abas de Lançamentos, quem acende é Lançamentos', () => {
    expect(ativos('/lancamentos/orcamento')).toEqual(['Lançamentos']);
    expect(ativos('/lancamentos')).toEqual(['Lançamentos']);
  });

  it('sub-rota funda continua marcando a origem', () => {
    // Sem isto o menu apaga a origem justamente quando se está fundo dentro.
    expect(ativos('/investimentos/operacoes/nova')).toEqual(['Investimentos']);
  });

  it('a Início é exata: ela não engole a árvore inteira', () => {
    expect(ativos('/inicio')).toEqual(['Início']);
    expect(navAtivo(ITENS[0], '/inicio/qualquer', ITENS)).toBe(false);
  });

  it('query string e fragmento não contam', () => {
    expect(ativos('/lancamentos?month=2026-08')).toEqual(['Lançamentos']);
    expect(ativos('/lancamentos/faturas?month=2026-08#topo')).toEqual(['Faturas']);
  });

  it('TESTE PELO NEGATIVO: prefixo parcial não casa', () => {
    // `/lancamentos-antigos` não é sub-rota de `/lancamentos`.
    expect(ativos('/lancamentos-antigos')).toEqual([]);
    expect(ativos('/ajustes')).toEqual([]);
  });

  it('AJUSTES NÃO É DESTINO: nenhum item acende dentro dele', () => {
    // Ele fica na engrenagem do cabeçalho. Se um dia virar aba, este teste
    // cai e obriga a decisão a ser explícita.
    expect(ativos('/ajustes/contas')).toEqual([]);
  });

  it('a barra tem CINCO destinos, e Ajustes não está entre eles', () => {
    expect(ITENS).toHaveLength(5);
    expect(ITENS.map((i) => i.path)).not.toContain('/ajustes');
  });
});

/**
 * O RÓTULO CURTO DA BARRA.
 *
 * Medido com a Archivo real a 13px/600 (o peso do item ativo, pior caso), a
 * largura útil de uma coluna é `tela ÷ 5 − 16`. "Lançamentos" (81,5px) e
 * "Investimentos" (84,8px) não cabiam nem com QUATRO colunas — 77,8px de útil
 * a 375px —, e `flex: 1` não encolhe abaixo de uma palavra que não quebra.
 */
describe('rótulo curto da barra inferior', () => {
  it('só abrevia quem não cabe', () => {
    const abreviados = ITENS.filter((i) => i.short).map((i) => i.label);
    expect(abreviados).toEqual(['Lançamentos', 'Investimentos']);
  });

  it('a abreviatura preserva a PALAVRA, não troca por outra', () => {
    // "Carteira" no lugar de "Investimentos" daria um segundo nome ao mesmo
    // destino, e a tela de destino diz o primeiro.
    for (const item of ITENS) {
      if (!item.short) continue;
      const raiz = item.short.replace(/\.$/, '');
      expect(item.label.startsWith(raiz)).toBe(true);
    }
  });

  it('nenhum rótulo de barra passa de 8 caracteres', () => {
    // Limiar grosseiro, mas é o que segura a regressão: a medição fina está
    // no docblock de `NavItem.short`.
    for (const item of ITENS) {
      expect((item.short ?? item.label).length, item.label).toBeLessThanOrEqual(8);
    }
  });
});

/**
 * O DOM DA CASCA — o describe que não existia.
 */
describe('ShellComponent · a casca', () => {
  function render(): HTMLElement {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(ShellComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  /**
   * A NAVEGAÇÃO LARGA MUDOU DE LUGAR — do lado para o cabeçalho.
   *
   * Era uma lateral fixa de 15rem e virou a barra de pílulas do redesign. O
   * que NÃO pode mudar é a garantia que já valia: a lista de destinos é uma
   * só, e só UM marco de navegação existe na árvore de acessibilidade em cada
   * largura — a outra sai por `display: none`, não por remoção do DOM.
   */
  it('a lista de destinos alimenta as DUAS barras, e é a mesma', () => {
    const raiz = render();

    const topo = [...raiz.querySelectorAll('.top-item')].map((a) => a.textContent?.trim());
    const baixo = [...raiz.querySelectorAll('.bottom-item')].map((a) =>
      a.getAttribute('aria-label'),
    );

    expect(topo).toHaveLength(5);
    // A inferior abrevia o RÓTULO, mas o nome acessível é o inteiro.
    expect(baixo).toEqual(topo);
  });

  /**
   * O GLIFO DA BARRA INFERIOR É DECORAÇÃO, e este teste guarda as duas
   * metades disso.
   *
   * ⚠️ A metade que pega defeito é a segunda: o ícone não pode VIRAR o
   * rótulo. Se alguém trocar o texto por um glifo para "ganhar espaço", o
   * item passa a ser reconhecível só por desenho — e num alvo de 56px com
   * cinco destinos, é exatamente a economia que alguém tenta fazer.
   */
  it('cada destino da barra inferior tem glifo E rótulo escrito', () => {
    const raiz = render();
    const itens = [...raiz.querySelectorAll('.bottom-item')];

    expect(itens).toHaveLength(5);
    for (const item of itens) {
      expect(item.querySelector('app-icon')).not.toBeNull();
      // O SVG é decoração: quem tem nome é o link.
      expect(item.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
      expect(item.querySelector('.bottom-label')?.textContent?.trim()).toBeTruthy();
    }
  });

  /**
   * TESTE PELO NEGATIVO: a lateral não pode voltar por engano.
   *
   * Ela não foi renomeada — foi removida, e o conteúdo deixou de recuar. Se
   * alguém reintroduzir `.sidebar` sem tirar a `.top-nav`, o app passa a ter
   * duas navegações largas ao mesmo tempo.
   */
  it('não existe mais navegação LATERAL', () => {
    const raiz = render();

    expect(raiz.querySelector('.sidebar')).toBeNull();
    expect(raiz.querySelector('.nav-item')).toBeNull();
    expect(raiz.querySelector('.top-nav')).not.toBeNull();
  });
});
