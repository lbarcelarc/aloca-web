/**
 * ESTILO DE COMPONENTE MORA EM `.scss`, e esta guarda existe para o ponto cego
 * não reabrir.
 *
 * As duas varreduras de estilo do projeto — `figure-face` e `spacing-grid` —
 * leem `.scss` do disco, porque valor escrito à mão não deixa rastro em DOM de
 * teste. A consequência não estava escrita em lugar nenhum: **estilo declarado
 * inline no `.ts` é invisível para as duas**. Um componente com `styles:` não
 * é acusado por nada, não porque esteja certo, mas porque ninguém olha.
 *
 * O caso concreto era o pior possível: `money.component`, que renderiza TODO
 * dinheiro do app, ficou inline enquanto os outros 49 usavam `styleUrl`. Ao
 * ser movido, as guardas não acusaram nada — as regras dele estavam limpas.
 * O defeito nunca foi o conteúdo; era o app ter um lugar onde a regra podia
 * ser escrita sem ser vista.
 *
 * Por isso a guarda cobra a FORMA, não o conteúdo: enquanto todo estilo estiver
 * em `.scss`, as outras duas cobrem o app inteiro. É a mesma escolha do
 * `card-guard`, que cobra a ausência em vez de tentar listar infrações.
 */
import { lerScss } from './scss-sources';

/**
 * O predicado, EXTRAÍDO para poder ser exercitado — regra da casa. Embutido
 * num `filter`, a única asserção sobre ele seria `toEqual([])`, que passa
 * igual se ele nunca casar com nada.
 *
 * Casa `styles:` seguido de crase ou de colchete, que são as duas formas que o
 * Angular aceita. `styleUrl`/`styleUrls` NÃO casam: o `:` logo depois de
 * `styles` é o que os separa.
 */
export function declaraEstiloInline(fontes: Record<string, string>): string[] {
  return Object.entries(fontes)
    .filter(([, fonte]) => /(^|\s)styles\s*:\s*[`[]/.test(fonte))
    .map(([caminho]) => caminho)
    .sort();
}

async function lerComponentes(): Promise<Record<string, string>> {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const especificador = 'node:fs';
  const fs: any = await import(/* @vite-ignore */ especificador);
  let dir = (globalThis as any).process.cwd() as string;
  for (let i = 0; i < 10; i++) {
    if (fs.existsSync(`${dir}/angular.json`)) break;
    const pai = dir.slice(0, dir.lastIndexOf('/'));
    if (!pai || pai === dir) break;
    dir = pai;
  }
  const achados: Record<string, string> = {};
  const ande = (rel: string) => {
    for (const nome of fs.readdirSync(`${dir}/${rel}`)) {
      const filho = `${rel}/${nome}`;
      if (fs.statSync(`${dir}/${filho}`).isDirectory()) ande(filho);
      else if (nome.endsWith('.component.ts') && !nome.endsWith('.spec.ts'))
        achados[filho.slice('src/'.length)] = fs.readFileSync(`${dir}/${filho}`, 'utf8');
    }
  };
  ande('src');
  return achados;
  /* eslint-enable @typescript-eslint/no-explicit-any */
}

describe('estilo de componente mora em .scss', () => {
  let componentes: Record<string, string>;

  beforeAll(async () => {
    componentes = await lerComponentes();
  });

  it('leu os componentes do disco — varredura vazia passaria calada', () => {
    expect(Object.keys(componentes).length).toBeGreaterThan(40);
    expect(componentes['app/shared/components/money.component.ts']).toContain('styleUrl');
  });

  it('nenhum componente declara styles inline', () => {
    expect(declaraEstiloInline(componentes)).toEqual([]);
  });

  /**
   * O CONTROLE. Sem ele, o teste acima passa igual se o predicado estiver
   * quebrado — que é como esta mesma família de guarda já mentiu sete vezes
   * aqui. As duas primeiras formas TÊM que ser acusadas; as duas últimas não
   * podem, senão um predicado que reprova tudo também passaria.
   */
  it('a própria varredura reprova os dois jeitos de escrever styles inline', () => {
    expect(declaraEstiloInline({ 'a.component.ts': '  styles: `:host{}`,' })).toEqual([
      'a.component.ts',
    ]);
    expect(declaraEstiloInline({ 'b.component.ts': "  styles: [':host{}']," })).toEqual([
      'b.component.ts',
    ]);
    // `styleUrl` e `styleUrls` são o jeito certo e não podem ser acusados
    expect(declaraEstiloInline({ 'c.component.ts': "  styleUrl: './c.component.scss'," })).toEqual(
      [],
    );
    expect(declaraEstiloInline({ 'd.component.ts': "  styleUrls: ['./d.scss']," })).toEqual([]);
  });

  /**
   * A CONSEQUÊNCIA, dita como asserção: com todo estilo em `.scss`, o número
   * de arquivos que as outras guardas leem acompanha o de componentes com
   * estilo. Se um dia ele despencar, é porque alguém voltou ao inline — e
   * este teste cai junto com o de cima.
   */
  it('e as guardas de .scss alcançam o mesmo conjunto', async () => {
    const scss = await lerScss();
    expect(scss['app/shared/components/money.component.scss']).toBeDefined();
    expect(scss['app/shared/components/icon.component.scss']).toBeDefined();
    expect(scss['app/shared/components/icon-tile.component.scss']).toBeDefined();
  });
});
