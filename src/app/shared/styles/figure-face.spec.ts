/**
 * A GUARDA DA FACE DO NÚMERO.
 *
 * Este teste não lê o DOM, e é o único do projeto que lê CÓDIGO-FONTE. A
 * razão é que o defeito que ele existe para impedir não aparece no DOM de
 * teste: jsdom não aplica estilo de componente nem resolve `font-family`, e
 * karma renderiza um componente por vez — a falha é justamente DOIS
 * componentes na mesma tela, um com a face do número e outro sem.
 *
 * O defeito, medido na produção em 28/08/2026: o herói da Início mostrava
 * R$ 5.146,24 em Plex Figures e a legenda do mesmo gráfico, logo abaixo, o
 * MESMO R$ 5.146,24 em Archivo. A causa não foi esquecimento de um arquivo;
 * foi haver um terceiro jeito de dizer "isto é figura" — `font-variant-
 * numeric: tabular-nums` escrito à mão no `.scss` do componente, que nenhuma
 * busca por `.tabular` encontra.
 *
 * Daqui em diante existe um jeito só: `@include fig.figura`. Quem escrever o
 * antigo cai aqui, na hora, com o caminho do arquivo.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * A varredura começa em `src/`, e NÃO em `src/app/`: a décima segunda
 * ocorrência da declaração à mão estava no `styles.scss` da raiz, fora do
 * alcance de uma varredura por feature. Foi o CSS PUBLICADO que a mostrou —
 * o teste, com a raiz curta demais, dizia que não havia nenhuma.
 *
 * As fontes são lidas do DISCO. O `import.meta.glob` com `?raw` foi tentado
 * primeiro e devolveu o `.scss` já COMPILADO — um parcial só com mixin vira
 * string vazia, e o teste passava sem ler nada. Ler o arquivo é o que faz a
 * asserção ser sobre o que está escrito.
 *
 * O import é dinâmico e por variável de propósito: assim o TypeScript não
 * exige `@types/node` no tsconfig dos testes só por causa deste arquivo.
 */
const RAIZ = 'src';
const MIXIN = 'app/shared/styles/_figure.scss';
const BASE = 'app/shared/styles/_base.scss';

async function nodeFs(): Promise<any> {
  const especificador = 'node:fs';
  return await import(/* @vite-ignore */ especificador);
}

async function arquivosScss(): Promise<Record<string, string>> {
  const fs = await nodeFs();
  const cwd = (globalThis as any).process.cwd() as string;
  const encontrados: Record<string, string> = {};
  const ande = (rel: string) => {
    for (const nome of fs.readdirSync(`${cwd}/${rel}`)) {
      const filho = `${rel}/${nome}`;
      if (fs.statSync(`${cwd}/${filho}`).isDirectory()) ande(filho);
      else if (nome.endsWith('.scss'))
        encontrados[filho.slice(RAIZ.length + 1)] = fs.readFileSync(`${cwd}/${filho}`, 'utf8');
    }
  };
  ande(RAIZ);
  return encontrados;
}

describe('face do número', () => {
  let fontes: Record<string, string>;

  beforeAll(async () => {
    fontes = await arquivosScss();
  });

  it('leu as fontes do disco — teste vazio passaria calado', () => {
    expect(Object.keys(fontes).length).toBeGreaterThan(10);
    expect(fontes[MIXIN]).toContain('@mixin figura');
  });

  it('nenhum .scss declara tabular-nums fora do mixin', () => {
    const infratores = Object.entries(fontes)
      .filter(([caminho]) => caminho !== MIXIN)
      .filter(([, fonte]) => /font-variant-numeric:\s*tabular-nums/.test(fonte))
      .map(([caminho]) => caminho);

    expect(infratores).toEqual([]);
  });

  it('o mixin aplica a face E o alinhamento — um sem o outro é o defeito', () => {
    expect(fontes[MIXIN]).toContain('font-family: var(--font-figure)');
    expect(fontes[MIXIN]).toContain('font-variant-numeric: tabular-nums');
  });

  it('não fixa peso: peso é posto, e posto tem classe própria', () => {
    expect(fontes[MIXIN]).not.toContain('font-weight');
  });

  /**
   * O NÚMERO DENTRO DA FRASE — E O PESO QUE ELE NÃO PODE TRAZER.
   *
   * `.tabular` é o posto CORRENTE e traz peso 500 junto. Em coluna isso é o
   * certo; no meio de um parágrafo de 400 os dígitos ficariam mais claros que
   * a frase, e o número passaria a saltar por PESO — que não é o que a face
   * existe para dizer. Numa frase quem manda no peso e no corpo é a frase.
   *
   * Por isso `.ui-figure-inline` é o mixin puro, e este teste existe pelo
   * negativo: qualquer `font-weight` ou `font-size` que entre nessa regra o
   * derruba.
   */
  it('a figura em frase não carrega peso nem corpo', () => {
    const bloco = /\.ui-figure-inline \{([^}]*)\}/.exec(fontes[BASE])?.[1] ?? '';
    expect(bloco).toContain('@include fig.figura');
    expect(bloco).not.toContain('font-weight');
    expect(bloco).not.toContain('font-size');
  });

  /**
   * O `!important` do posto é GARANTIA, não preguiça, e a razão está escrita
   * no `_base.scss` com a medição que a sustenta. Sem esta asserção, removê-lo
   * não derruba teste nenhum e o defeito do Fiscal volta em silêncio: regra de
   * componente vence a global por construção, porque o Angular acrescenta
   * `[_ngcontent]` a cada seletor composto e a global não tem atributo nenhum.
   */
  it('o corpo e o peso do posto são !important — é o que impede a sobrescrita', () => {
    const posto = /\.ui-figure \{([\s\S]*?)\n\}/.exec(fontes[BASE])?.[1] ?? '';
    expect(posto).toContain('font-size: var(--figure-fechamento) !important');
    expect(posto).toContain('font-weight: var(--figure-fechamento-peso) !important');

    const apurado = /\.ui-figure\.is-apurado \{([^}]*)\}/.exec(fontes[BASE])?.[1] ?? '';
    expect(apurado).toContain('var(--figure-apurado) !important');
    expect(apurado).toContain('var(--figure-apurado-peso) !important');
  });
});
