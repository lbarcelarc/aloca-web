/**
 * O MATERIAL É UM SÓ, E A SUBNAV TAMBÉM.
 *
 * Esta guarda existe pela mesma razão do `figure-face.spec`: a rodada do vidro
 * criou uma receita de CINCO declarações que precisam andar juntas — tinte,
 * desfoque, contorno, brilho da aresta e sombra — consumida por quatro
 * superfícies. Escrita à mão em cada uma, ela diverge na primeira mudança de
 * alfa, e a cópia que fica errada é a que ninguém está olhando.
 *
 * O defeito é a AUSÊNCIA de `@include`, e ausência não deixa rastro em DOM de
 * teste — daí a leitura de código-fonte, que é o precedente da casa
 * (`figure-face`, `spacing-grid`, `estilo-em-scss`).
 *
 * ⚠️ **AS DUAS VARREDURAS TÊM AUTOTESTE**, e ele não é zelo: uma varredura
 * verde que nunca foi exercitada contra um caso que ela DEVE pegar mede o
 * próprio alcance, não o código. É a lição que este projeto já pagou seis
 * vezes.
 */
import { lerScss } from '../testing/scss-sources';

const FONTE_DO_MATERIAL = 'app/shared/styles/_material.scss';
const FONTE_DA_SUBNAV = 'app/shared/styles/_subnav.scss';

/**
 * ⚠️ **A PRIMEIRA VERSÃO ANCORAVA NO INÍCIO DA LINHA, e o mutante passou.**
 * `.mutante { backdrop-filter: blur(2px); }` numa linha só não casava com
 * `^\s*backdrop-filter:` — a declaração vem depois da chave. Achado ao rodar
 * o mutante, que é a razão de o autoteste existir: sem ele a guarda teria
 * nascido cega ao caso mais provável (uma regra curta escrita de uma vez).
 *
 * Hoje a declaração é procurada em QUALQUER posição da linha, e o que isenta
 * é a linha ser COMENTÁRIO — a palavra aparece nas notas que explicam a
 * decisão, e proibi-la ali proibiria escrever sobre ela.
 */
function ehDeclaracaoDeDesfoque(linha: string): boolean {
  const t = linha.trim();
  if (t.startsWith('*') || t.startsWith('//') || t.startsWith('/*')) return false;
  return /(-webkit-)?backdrop-filter\s*:/.test(linha);
}

/** Linhas de `backdrop-filter` fora do arquivo que define o material. */
export function desfoqueForaDoMaterial(fontes: Record<string, string>): string[] {
  return Object.entries(fontes).flatMap(([caminho, fonte]) => {
    if (caminho === FONTE_DO_MATERIAL) return [];
    return (
      fonte
        .split('\n')
        .map((linha, i) => [linha, i] as const)
        /* Só DECLARAÇÃO conta: o nome da propriedade aparece em comentário que
         explica a decisão, e proibir a palavra proibiria escrever sobre ela. */
        .filter(([linha]) => ehDeclaracaoDeDesfoque(linha))
        .map(([linha, i]) => `${caminho}:${i + 1} → ${linha.trim()}`)
    );
  });
}

/** Blocos que estilizam `.subnav` fora do arquivo que a define. */
export function subnavForaDoMixin(fontes: Record<string, string>): string[] {
  return Object.entries(fontes).flatMap(([caminho, fonte]) => {
    if (caminho === FONTE_DA_SUBNAV) return [];
    return fonte
      .split('\n')
      .map((linha, i) => [linha, i] as const)
      .filter(([linha]) => /^\s*\.subnav\b[^;]*\{/.test(linha))
      .map(([linha, i]) => `${caminho}:${i + 1} → ${linha.trim()}`);
  });
}

describe('o material do vidro', () => {
  let fontes: Record<string, string>;

  beforeAll(async () => {
    fontes = await lerScss();
  });

  it('leu as fontes — teste vazio passaria calado', () => {
    expect(Object.keys(fontes).length).toBeGreaterThan(10);
    expect(fontes[FONTE_DO_MATERIAL]).toContain('@mixin vidro');
    expect(fontes[FONTE_DO_MATERIAL]).toContain('@mixin barra');
    expect(fontes[FONTE_DA_SUBNAV]).toContain('@mixin subnav');
  });

  it('nenhum `backdrop-filter` escrito fora do material', () => {
    expect(desfoqueForaDoMaterial(fontes)).toEqual([]);
  });

  it('nenhuma folha estiliza `.subnav` por conta própria', () => {
    expect(subnavForaDoMixin(fontes)).toEqual([]);
  });

  /**
   * ⚠️ O CONTROLE. Sem ele, um predicado que não casasse com NADA devolveria
   * lista vazia e as duas asserções acima passariam sobre um app inteiro
   * escrito à mão.
   */
  it('as duas varreduras reprovam o caso que existem para pegar', () => {
    expect(
      desfoqueForaDoMaterial({ 'x.scss': '.a {\n  backdrop-filter: blur(20px);\n}' }),
    ).toHaveLength(1);
    expect(
      desfoqueForaDoMaterial({ 'x.scss': '  -webkit-backdrop-filter: blur(4px);' }),
    ).toHaveLength(1);
    /* ⚠️ O CASO QUE DERRUBOU A PRIMEIRA VERSÃO: regra inteira numa linha só.
       Sem esta asserção a guarda voltaria a ancorar no início da linha e
       continuaria verde. */
    expect(
      desfoqueForaDoMaterial({ 'x.scss': '.mutante { backdrop-filter: blur(2px); }' }),
    ).toHaveLength(1);
    // e NÃO reprova a palavra dentro de comentário, que é onde a decisão mora
    expect(desfoqueForaDoMaterial({ 'x.scss': ' * o custo do backdrop-filter é...' })).toEqual([]);

    expect(subnavForaDoMixin({ 'x.scss': '.subnav a {\n  color: red;\n}' })).toHaveLength(1);
    expect(subnavForaDoMixin({ 'x.scss': '.subnav {\n  display: flex;\n}' })).toHaveLength(1);
    // `@include sub.subnav;` é o uso correto e não pode ser acusado
    expect(subnavForaDoMixin({ 'x.scss': '@include sub.subnav;' })).toEqual([]);
  });
});
