/**
 * O VOCABULÁRIO DO CARTÃO É UM SÓ — a cabeça, os corpos e a lista de filete.
 *
 * Irmã de `material.spec`, e pela mesma razão. `_card-head.scss` e
 * `_rows.scss` juntam declarações que precisam CONCORDAR entre si e são
 * consumidas por mais de um bloco: o respiro da cabeça e o do primeiro corpo
 * (que se anulam), o fio da junta, o corpo da descrição e o do valor, o
 * alinhamento à direita. Escritas à mão em cada `.scss`, divergem na primeira
 * mudança — e a cópia que fica errada é a que ninguém está olhando.
 *
 * O defeito é a AUSÊNCIA de `@include`, que não deixa rastro em DOM de teste:
 * daí a leitura de código-fonte, precedente da casa (`figure-face`,
 * `spacing-grid`, `material`, `estilo-em-scss`).
 *
 * ⚠️ **AS VARREDURAS TÊM AUTOTESTE, e ele não é zelo.** Uma varredura verde
 * que nunca foi exercitada contra um caso que ela DEVE pegar mede o próprio
 * alcance, não o código. Este projeto já pagou a lição sete vezes, e o
 * autoteste daqui pegou o próprio erro na primeira versão — ver
 * `ehRegraDoVocabulario`.
 */
import { lerScss } from '../testing/scss-sources';

const FONTE_DAS_LINHAS = 'app/shared/styles/_rows.scss';
const FONTE_DA_CABECA = 'app/shared/styles/_card-head.scss';

/**
 * ⚠️ **A PRIMEIRA VERSÃO ANCORAVA O SELETOR NO INÍCIO DA LINHA e deixava
 * passar o caso mais provável**: o seletor descendente (`.accounts .row {`),
 * que é exatamente como alguém reescreveria a lista dentro do próprio bloco.
 * Achado ao rodar o mutante — a mesma forma que derrubou a primeira versão da
 * guarda do material.
 *
 * Duas isenções, as duas estruturais:
 *
 *   - **linha de COMENTÁRIO** — as classes são citadas nas notas que explicam
 *     a decisão, e proibi-las ali proibiria escrever sobre elas;
 *   - **`@include`** — é o uso correto.
 *
 * E só ABERTURA DE BLOCO conta: a classe citada dentro de um valor (uma
 * transição, um `content`) não é regra.
 */
function ehRegraDoVocabulario(linha: string, classes: RegExp): boolean {
  const t = linha.trim();
  if (t.startsWith('*') || t.startsWith('//') || t.startsWith('/*')) return false;
  if (t.startsWith('@include')) return false;
  if (!t.includes('{')) return false;
  return classes.test(t.slice(0, t.indexOf('{')));
}

function varrer(fontes: Record<string, string>, dono: string, classes: RegExp): string[] {
  return Object.entries(fontes).flatMap(([caminho, fonte]) => {
    if (caminho === dono) return [];
    return fonte
      .split('\n')
      .map((linha, i) => [linha, i] as const)
      .filter(([linha]) => ehRegraDoVocabulario(linha, classes))
      .map(([linha, i]) => `${caminho}:${i + 1} → ${linha.trim()}`);
  });
}

/** Blocos que estilizam `.row`/`.rows` fora do arquivo que os define. */
export function linhasForaDoMixin(fontes: Record<string, string>): string[] {
  return varrer(fontes, FONTE_DAS_LINHAS, /\.rows?\b/);
}

/** Blocos que estilizam `.card-head`/`.card-body` fora do arquivo que os define. */
export function cabecaForaDoMixin(fontes: Record<string, string>): string[] {
  return varrer(fontes, FONTE_DA_CABECA, /\.card-(head|body)\b/);
}

describe('o vocabulário do cartão', () => {
  let fontes: Record<string, string>;

  beforeAll(async () => {
    fontes = await lerScss();
  });

  it('leu as fontes — teste vazio passaria calado', () => {
    expect(Object.keys(fontes).length).toBeGreaterThan(10);
    expect(fontes[FONTE_DAS_LINHAS]).toContain('@mixin linhas');
    expect(fontes[FONTE_DA_CABECA]).toContain('@mixin cabeca');
    expect(fontes[FONTE_DA_CABECA]).toContain('@mixin corpos');
  });

  it('nenhuma folha estiliza `.row` por conta própria', () => {
    expect(linhasForaDoMixin(fontes)).toEqual([]);
  });

  it('nenhuma folha estiliza `.card-head` nem `.card-body` por conta própria', () => {
    expect(cabecaForaDoMixin(fontes)).toEqual([]);
  });

  /**
   * ⚠️ O CONTROLE. Sem ele, um predicado que não casasse com NADA devolveria
   * lista vazia e as duas asserções acima passariam sobre um app inteiro
   * escrito à mão — `expect(infratores).toEqual([])` sozinho não prova nada.
   */
  it('as varreduras reprovam os casos que existem para pegar', () => {
    expect(linhasForaDoMixin({ 'x.scss': '.row {\n  padding: 8px;\n}' })).toHaveLength(1);
    expect(linhasForaDoMixin({ 'x.scss': '.rows { margin: 0; }' })).toHaveLength(1);
    /* ⚠️ O CASO QUE DERRUBOU A PRIMEIRA VERSÃO: seletor descendente, que é
       como a regra volta a ser escrita dentro do bloco que a usa. */
    expect(linhasForaDoMixin({ 'x.scss': '.accounts .row {\n  gap: 4px;\n}' })).toHaveLength(1);
    expect(linhasForaDoMixin({ 'x.scss': '.row .val strong { font-size: 12px; }' })).toHaveLength(
      1,
    );

    expect(cabecaForaDoMixin({ 'x.scss': '.card-head { padding: 0; }' })).toHaveLength(1);
    expect(
      cabecaForaDoMixin({ 'x.scss': '.card-body + .card-body {\n  border: 0;\n}' }),
    ).toHaveLength(1);
    expect(cabecaForaDoMixin({ 'x.scss': '.duas .card-head h2 { font-size: 9px; }' })).toHaveLength(
      1,
    );

    // o uso correto não é acusado
    expect(linhasForaDoMixin({ 'x.scss': '@include rows.linhas;' })).toEqual([]);
    expect(cabecaForaDoMixin({ 'x.scss': '@include head.cabeca;' })).toEqual([]);
    // nem a classe citada em comentário, que é onde a decisão mora
    expect(linhasForaDoMixin({ 'x.scss': ' * a `.row` sangra de ponta a ponta {' })).toEqual([]);
    expect(cabecaForaDoMixin({ 'x.scss': ' // o `.card-head` do protótipo {' })).toEqual([]);
    // nem uma classe que apenas COMEÇA igual — `.rowdy` não é `.row`
    expect(linhasForaDoMixin({ 'x.scss': '.rowdy { color: red; }' })).toEqual([]);
    expect(cabecaForaDoMixin({ 'x.scss': '.card-header-x { color: red; }' })).toEqual([]);
  });
});
