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
});
