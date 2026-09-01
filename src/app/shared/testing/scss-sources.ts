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

/**
 * A RAIZ DO REPOSITÓRIO, e não `process.cwd()`.
 *
 * Antes daqui saía `cwd` direto, e a suíte só funcionava se fosse invocada da
 * raiz: rodada de dentro de uma subpasta, as duas guardas de `.scss`
 * estouravam com `ENOENT: scandir '.../src/app/src'`. Custou duas
 * investigações nesta sequência, e o sintoma — duas suítes falhando ao
 * CARREGAR — não se parece nem um pouco com a causa.
 *
 * Sobe procurando `angular.json`. Se não achar, devolve `cwd`, que é o
 * comportamento antigo.
 */
async function raizDoRepo(fs: any): Promise<string> {
  let dir = (globalThis as any).process.cwd() as string;
  for (let i = 0; i < 10; i++) {
    if (fs.existsSync(`${dir}/angular.json`)) return dir;
    const pai = dir.slice(0, dir.lastIndexOf('/'));
    if (!pai || pai === dir) break;
    dir = pai;
  }
  return (globalThis as any).process.cwd() as string;
}

export async function lerScss(): Promise<Record<string, string>> {
  const fs = await nodeFs();
  const cwd = await raizDoRepo(fs);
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
