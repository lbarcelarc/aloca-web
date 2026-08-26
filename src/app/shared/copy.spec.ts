/**
 * VOCABULÁRIO INTERNO NÃO CHEGA À TELA — varrido em TODOS os templates.
 *
 * Este teste não olha uma feature: olha o app inteiro. A rodada que o criou
 * achou "a API" em nove telas, a pluralização defensiva "(s)" em seis lugares
 * e o status `PAID` escrito como "compra paga" logo acima de um "Falta pagar"
 * — a mesma palavra significando o oposto do que o leitor entende.
 *
 * Corrigir só onde alguém olhou deixa o resto voltar na próxima feature. Aqui
 * a regra vale para o que ainda vai ser escrito.
 *
 * Comentário de template é para quem mantém o código e fica de fora: as
 * razões que os `<!-- -->` carregam são metade da documentação deste projeto.
 */
// `import.meta.glob` é do Vite e não está no tipo padrão de `ImportMeta`.
interface ViteImportMeta {
  glob(pattern: string, options: Record<string, unknown>): Record<string, string>;
}

const templates = (import.meta as unknown as ViteImportMeta).glob('/src/app/**/*.html', {
  eager: true,
  query: '?raw',
  import: 'default',
});

/** O texto que o usuário vê: o arquivo menos os comentários. */
function visible(html: string): string {
  return html.replace(/<!--[\s\S]*?-->/g, ' ');
}

interface Proibido {
  padrao: RegExp;
  porque: string;
}

const PROIBIDOS: Proibido[] = [
  {
    padrao: /\ba API\b|\bA API\b|\bà API\b|\bda API\b|\bpela API\b/,
    porque: 'quem usa o app não tem uma API — diga o que acontece, não quem faz',
  },
  {
    padrao: /\(s\)/,
    porque: 'pluralização defensiva lê como mensagem de sistema; use um ternário',
  },
  {
    padrao: /endpoint/i,
    porque: 'vocabulário de integração',
  },
];

describe('texto de tela', () => {
  it('encontra os templates para varrer', () => {
    // Sem esta guarda, um glob que não casa nada faria a varredura passar
    // vazia — e o teste viraria decoração.
    expect(Object.keys(templates).length).toBeGreaterThan(20);
  });

  for (const { padrao, porque } of PROIBIDOS) {
    it(`nenhum template visível diz ${padrao} — ${porque}`, () => {
      const culpados = Object.entries(templates)
        .filter(([, html]) => padrao.test(visible(html)))
        .map(([caminho]) => caminho);

      expect(culpados).toEqual([]);
    });
  }

  it('o status interno "pago" não descreve compra no cartão', () => {
    // "compra paga" aparecia a poucos centímetros de "Falta pagar R$ 705,00".
    // Em conta de caixa "lançamento já pago" é o conceito do usuário e
    // continua valendo — o que sai é a compra no cartão.
    const culpados = Object.entries(templates)
      .filter(([, html]) => /compras? (já )?pagas?\b/.test(visible(html)))
      .map(([caminho]) => caminho);

    expect(culpados).toEqual([]);
  });

  it('a varredura PEGA o padrão quando ele existe', () => {
    // Teste do teste: sem isto, um `visible()` que apagasse tudo faria as
    // asserções acima passarem para sempre.
    const fake = '<p>foi a API que recusou</p><!-- a API recusa: comentário -->';
    expect(PROIBIDOS[0].padrao.test(visible(fake))).toBe(true);
    expect(visible('<!-- a API recusa -->').trim()).toBe('');
  });
});

/**
 * O MESMO VARREDOR NOS TEXTOS QUE MORAM EM `.ts`.
 *
 * A varredura de template acima passou verde enquanto seis arquivos diziam
 * "Não foi possível falar com a API" — mensagem de erro não mora em template,
 * mora em literal de string. Guarda que cobre metade do app deixa a outra
 * metade voltar na próxima feature.
 *
 * Aqui só entram os LITERAIS: docblock e comentário de código falam de API o
 * tempo todo, de propósito, e são para quem mantém o código.
 */
const fontes = (import.meta as unknown as ViteImportMeta).glob('/src/app/**/*.ts', {
  eager: true,
  query: '?raw',
  import: 'default',
});

/** Comentários fora; sobra o código, de onde saem os literais. */
function semComentarios(ts: string): string {
  return ts.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
}

/** Só o que pode chegar ao usuário: texto entre aspas com acento ou espaço. */
function literais(ts: string): string[] {
  const encontrados = semComentarios(ts).match(/'[^'\n]{6,}'|"[^"\n]{6,}"|`[^`\n]{6,}`/g) ?? [];
  // Caminho de rota, seletor e classe CSS não são frase: exigir espaço corta
  // a maior parte deles sem precisar de lista de exceção.
  return encontrados.filter((texto) => / /.test(texto));
}

describe('texto que mora em .ts', () => {
  const alvos = Object.entries(fontes).filter(([caminho]) => !caminho.endsWith('.spec.ts'));

  it('encontra os arquivos para varrer', () => {
    expect(alvos.length).toBeGreaterThan(20);
  });

  for (const { padrao, porque } of PROIBIDOS) {
    it(`nenhum literal diz ${padrao} — ${porque}`, () => {
      const culpados = alvos
        .filter(([, ts]) => literais(ts).some((texto) => padrao.test(texto)))
        .map(([caminho]) => caminho);

      expect(culpados).toEqual([]);
    });
  }

  it('a varredura PEGA o literal e IGNORA o comentário', () => {
    // Teste do teste, do mesmo jeito da varredura de template.
    const fake = `// a API recusa: comentário\nconst m = 'foi a API que recusou';`;
    expect(literais(fake).some((t) => PROIBIDOS[0].padrao.test(t))).toBe(true);
    expect(literais(`/** a API recusa */\nconst n = 1;`)).toEqual([]);
  });
});
