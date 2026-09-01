/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * A GRADE DE 4, E POR QUE ELA SOBREVIVEU À OUTRA ESCALA.
 *
 * Medido numa única tela da Início, antes desta rodada: 9 valores distintos na
 * grade (41 ocorrências) e 9 valores distintos FORA dela (27 ocorrências).
 * Não era resíduo — era metade do espaçamento da tela, e os valores de fora
 * (`0,15 · 0,35 · 0,6 · 0,85 · 1,1 · 1,4 rem`) formavam uma segunda escala
 * coerente, com passos de ~0,25rem.
 *
 * A pergunta certa não era "qual é mais limpa", e sim "a escala à mão resolve
 * algo que a grade não resolve". Resposta medida: **não**. Ela tem o MESMO
 * passo, só deslocado 0,1rem — não é mais fina, não distingue mais casos. O
 * que ela fazia era impedir que dois arquivos concordassem sem se copiarem.
 * Custo de eliminá-la, medido nos cartões: 3 a 8px por cartão.
 *
 * Este teste lê o código-fonte pela mesma razão do `figure-face.spec`: o
 * defeito é a AUSÊNCIA de token, e valor escrito à mão não deixa rastro em
 * DOM de teste.
 *
 * ---- as três isenções, e por que cada uma não é espaçamento ----
 *
 * 1. **Negativo** — `-1px` é o recorte do `.visually-hidden` e do balão de
 *    termo fechado: técnica de acessibilidade.
 * 2. **≤ 2px** — espessura de fio (`gap: 2px` entre marcador e texto). O menor
 *    token (4px) separaria o que deve ler como uma coisa só.
 * 3. **Dentro de `calc()`** — o `+ 5px` do fio duplo é a ALTURA do traço
 *    (2 + vão 2 + 1), não um respiro.
 */
import { lerScss } from '../testing/scss-sources';

const PROPRIEDADES =
  /^\s*(margin|padding|gap|row-gap|column-gap|top|right|bottom|left|inset)[a-z-]*\s*:\s*([^;]+);/;

function foraDaGrade(fonte: string, caminho: string): string[] {
  const fora: string[] = [];
  fonte.split('\n').forEach((linha, i) => {
    const m = PROPRIEDADES.exec(linha);
    if (!m) return;
    const valor = m[2];
    if (valor.includes('calc(')) return;
    for (const [, num, unidade] of valor.matchAll(/(-?\d*\.?\d+)(rem|px)/g)) {
      const px = unidade === 'rem' ? parseFloat(num) * 16 : parseFloat(num);
      if (px <= 2) continue;
      if (Math.abs(px % 4) > 0.001) fora.push(`${caminho}:${i + 1} → ${valor.trim()} (${px}px)`);
    }
  });
  return fora;
}

describe('grade de espaçamento', () => {
  let fontes: Record<string, string>;

  beforeAll(async () => {
    fontes = await lerScss();
  });

  it('leu as fontes — teste vazio passaria calado', () => {
    expect(Object.keys(fontes).length).toBeGreaterThan(10);
  });

  it('nenhum espaçamento fora da grade de 4', () => {
    const fora = Object.entries(fontes).flatMap(([caminho, fonte]) => foraDaGrade(fonte, caminho));
    expect(fora).toEqual([]);
  });

  it('a própria varredura reprova um valor fora — senão ela não prova nada', () => {
    expect(foraDaGrade('  padding: 1.1rem 1.4rem;', 'x.scss').length).toBe(2);
    expect(foraDaGrade('  margin: 0.85rem 0 0;', 'x.scss').length).toBe(1);
    // O passo mais fino da escala à mão (0,35rem = 5,6px) TEM que ser
    // reprovado: sem esta linha, afrouxar a isenção do fio de cabelo de 2px
    // para 6px deixaria metade da segunda escala voltar sem derrubar nada —
    // medido por mutação.
    expect(foraDaGrade('  gap: 0.35rem;', 'x.scss').length).toBe(1);
    // O CONTROLE EM `px`, e ele é a metade que faltava: as três linhas acima
    // são todas em `rem`, então uma varredura que só entendesse `rem`
    // passaria por elas e voltaria VERDE sobre um arquivo escrito em `px`.
    // `11px` é o valor mais frequente fora da grade no material que entrou
    // nesta rodada — 38 ocorrências, `gap` de ícone↔texto e `padding` de
    // linha —, e é o caso que a guarda TEM que pegar para a migração
    // significar alguma coisa.
    expect(foraDaGrade('  padding: 11px;', 'x.scss').length).toBe(1);
    expect(foraDaGrade('  padding: 11px 18px;', 'x.scss').length).toBe(2);
    // e NÃO reprova as três isenções
    expect(foraDaGrade('  margin: -1px;', 'x.scss')).toEqual([]);
    expect(foraDaGrade('  gap: 2px;', 'x.scss')).toEqual([]);
    expect(foraDaGrade('  padding-bottom: calc(var(--space-2) + 5px);', 'x.scss')).toEqual([]);
  });
});
