/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * As fontes `.scss` do projeto, lidas do DISCO.
 *
 * Duas guardas precisam delas — a da face do número e a da grade de
 * espaçamento —, e ambas checam AUSÊNCIA: valor escrito à mão não deixa
 * rastro em DOM de teste.
 *
 * O `import.meta.glob` com `?raw` foi tentado primeiro e devolveu o `.scss` já
 * COMPILADO (um parcial só com mixin vira string vazia, e o teste passava sem
 * ler nada). O import dinâmico por variável é para o TypeScript não exigir
 * `@types/node` no tsconfig dos testes só por causa disto.
 *
 * A raiz é `src/`, e não `src/app/`: a primeira versão da guarda da face
 * começava em `src/app/` e jurava que não havia ocorrência nenhuma, enquanto a
 * regra estava no `styles.scss` da raiz.
 */
export const RAIZ_SCSS = 'src';

async function nodeFs(): Promise<any> {
  const especificador = 'node:fs';
  return await import(/* @vite-ignore */ especificador);
}

export async function lerScss(): Promise<Record<string, string>> {
  const fs = await nodeFs();
  const cwd = (globalThis as any).process.cwd() as string;
  const achados: Record<string, string> = {};
  const ande = (rel: string) => {
    for (const nome of fs.readdirSync(`${cwd}/${rel}`)) {
      const filho = `${rel}/${nome}`;
      if (fs.statSync(`${cwd}/${filho}`).isDirectory()) ande(filho);
      else if (nome.endsWith('.scss'))
        achados[filho.slice(RAIZ_SCSS.length + 1)] = fs.readFileSync(`${cwd}/${filho}`, 'utf8');
    }
  };
  ande(RAIZ_SCSS);
  return achados;
}
