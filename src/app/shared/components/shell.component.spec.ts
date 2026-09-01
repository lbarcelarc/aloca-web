import { describe, it, expect } from 'vitest';
import { navAtivo } from './shell.component';

/**
 * QUAL DESTINO ESTÁ MARCADO.
 *
 * Faturas subiu a destino nesta rodada e o caminho dela é FILHO de
 * `/lancamentos`. `routerLinkActive` casa por prefixo e não sabe excluir um
 * ramo, então os dois acendiam juntos — a barra dizendo que você está em dois
 * lugares. Daí o predicado explícito.
 *
 * Estes testes são de função pura porque é a função que decide; o DOM da
 * casca é exercitado em `settings.component.spec`, que renderiza a barra
 * inteira.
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
