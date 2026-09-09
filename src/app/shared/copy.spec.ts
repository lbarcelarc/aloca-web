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
  {
    // `(s)` já estava aqui e não pegava `(ões)`, `(es)` nem `(aram)` — oito
    // lugares diziam "posição(ões)" e "mês(es)" com a contagem na MESMA
    // linha, e a varredura passava verde. A lista vem da guarda equivalente
    // do `aloca-api`.
    //
    // O `\w` antes do parêntese NÃO é detalhe: a sufixação sempre gruda na
    // palavra ("mês(es)", "posição(ões)"), e sem ele a alternativa `a` casava
    // `find((a) => …)` em dois arquivos de código. Lá a varredura do `aloca-api`
    // não sofre porque ela só olha literal que PARECE FRASE (três palavras);
    // aqui o extrator aceita qualquer literal com espaço, e a diferença
    // aparece. Pela mesma razão a alternativa `a` sozinha saiu: ela casaria
    // qualquer `(a)` de código sem ganhar nada.
    padrao: /\w\((?:ões|es|s|ram|aram|eis|is)\)/,
    porque: 'pluralização defensiva lê como mensagem de sistema, e a contagem já está na frase',
  },
];

/**
 * DECIMAL CRU NA TELA — a quarta família, achada MEDINDO e não varrendo.
 *
 * A API entrega decimal como STRING com ponto (`"8.00"`, `"100.00"`,
 * `"0.006434"`). É o formato certo do contrato e o formato errado dentro de
 * uma frase em português: interpolado direto, sai `100.00%` — que foi medido
 * na tela em 08/09/2026 no MESMO card em que `R$ 4.809,00` já usava vírgula.
 *
 * Eram QUATRO ocorrências, e nenhuma tinha teste que lesse o texto:
 * `{{ item.percentage }}%`, `{{ data.annualReturnRate }}%`,
 * `{{ data.effectiveMonthlyRate }}` e o `toFixed(1)` do tamanho do arquivo na
 * importação ("O arquivo tem 2.4 MB").
 *
 * ---
 * O SINAL É A INTERPOLAÇÃO CRUA, e é isso que o torna preciso
 *
 * Não dá para ver o TIPO de uma expressão com regex. O que dá é reconhecer a
 * FORMA do defeito: um acesso de propriedade direto ao modelo, sem pipe e sem
 * chamada, cujo último segmento tem nome de decimal. Pipe (`| money`,
 * `| decimal`) e chamada (`rate(x)`, `valueOf(x)`) são presumidos formatados —
 * a mesma troca que a varredura de data do `aloca-api` faz, e pela mesma
 * razão: a lista de radicais é curta e um nome novo se resolve acrescentando-o.
 *
 * ⚠️ **`percent` entrou como radical PRÓPRIO em 09/09/2026.** `percentage` não
 * o cobre: a âncora `$` casa o fim do nome, e `gain.percent` — a rentabilidade
 * do mês, escala 2 — passava batido pela varredura inteira. `usedPercent` casa
 * o radical novo e é INTEIRO travado em 100 (largura de barra), por isso entrou
 * na lista de exceção junto.
 *
 * O radical casa só o ÚLTIMO segmento do caminho. Casando o caminho inteiro,
 * `data.initialPatrimonyComposition.answers` era acusado por causa de
 * "Patrimony" — uma frase inteira tratada como número.
 *
 * ---
 * O LIMITE, DECLARADO: um decimal que chegue à tela por um método do
 * componente (`valueOf(operation)`) passa batido. Isto pega a forma comum, não
 * todas. A defesa do resto é `formatDecimal` existir e ter nome.
 */
const RADICAL_DE_DECIMAL =
  /(percentage|percent|rate|amount|valor|saldo|balance|price|cost|principal|yield|contribution|total)$/i;

/** Nomes que casam o radical e são INTEIROS — plural resolvido, sem decimal. */
const INTEIROS =
  /^(installmentTotal|accountCount|positionsAtCost|pricedPositions|totalRows|usedPercent)$/;

export function decimalCru(expressao: string): boolean {
  const e = expressao.trim();
  // Pipe, chamada ou ternário: presume-se formatado.
  if (/[|(?]/.test(e)) return false;
  const folha = e.split('.').pop()?.trim() ?? '';
  return RADICAL_DE_DECIMAL.test(folha) && !INTEIROS.test(folha);
}

/** As interpolações `{{ … }}` de um template, sem os comentários. */
function interpolacoes(html: string): string[] {
  return [...visible(html).matchAll(/\{\{([^}]{1,160})\}\}/g)].map((m) => m[1]);
}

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

  /**
   * Ver o docblock de `RADICAL_DE_DECIMAL`. Este teste olha a FORMA da
   * interpolação, e o par abaixo ("PEGA / não pega") é o que impede a guarda
   * de medir o próprio alcance.
   */
  it('nenhum decimal do contrato vai CRU para a tela', () => {
    const culpados = Object.entries(templates)
      .flatMap(([caminho, html]) =>
        interpolacoes(html)
          .filter(decimalCru)
          .map((e) => `${caminho}  {{${e.trim()}}}`),
      )
      .sort();

    expect(culpados).toEqual([]);
  });

  it('a varredura de decimal PEGA a forma crua e IGNORA a formatada', () => {
    // As três que existiam de verdade, medidas na tela em 08/09/2026.
    expect(decimalCru('item.percentage')).toBe(true);
    expect(decimalCru('data.annualReturnRate')).toBe(true);
    expect(decimalCru('data.effectiveMonthlyRate')).toBe(true);
    // ⚠️ O CONTROLE DO RADICAL NOVO. `percentage` não cobre `percent`: a
    // âncora casa o FIM do nome, e a rentabilidade do mês passava batido.
    expect(decimalCru('snapshot.monthlyGain.percent')).toBe(true);
    expect(decimalCru('monthlyGain().gain.percent | decimal: 2')).toBe(false);
    // E o que casa o radical novo sendo INTEIRO continua isento: `usedPercent`
    // vem travado em 100 porque é largura de barra.
    expect(decimalCru('usage().usedPercent')).toBe(false);
    // O conserto não pode ser acusado: senão o único jeito de calar a guarda
    // seria voltar ao cru.
    expect(decimalCru('item.percentage | decimal')).toBe(false);
    expect(decimalCru('row.budget.limitAmount | money')).toBe(false);
    expect(decimalCru('valueOf(operation)')).toBe(false);
    // Inteiro não tem separador decimal.
    expect(decimalCru('item.installmentTotal')).toBe(false);
    expect(decimalCru('parts.pricedPositions')).toBe(false);
    // O radical casa a FOLHA: casando o caminho inteiro, uma frase virava
    // número por causa de "Patrimony" no meio do caminho.
    expect(decimalCru('data.initialPatrimonyComposition.answers')).toBe(false);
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

  /**
   * O `toFixed` fica DENTRO do literal quando o número é interpolado numa
   * template string — que é como ele chegou à tela: "O arquivo tem 2.4 MB".
   */
  it('nenhum literal interpola toFixed', () => {
    const culpados = alvos
      .filter(([, ts]) => literais(ts).some((texto) => /\.toFixed\s*\(/.test(texto)))
      .map(([caminho]) => caminho);

    expect(culpados).toEqual([]);
  });

  it('a varredura de toFixed PEGA a interpolação e IGNORA a geometria', () => {
    // O caso real: `${(bytes / 1048576).toFixed(1)} MB`.
    expect(
      literais('const m = `${(b / 1048576).toFixed(1)} MB de arquivo`;').some((t) =>
        /\.toFixed\s*\(/.test(t),
      ),
    ).toBe(true);
    // Coordenada de SVG não é frase e não tem espaço nem acento: o extrator
    // de literais já a deixa de fora, e é onde o `toFixed` é legítimo.
    expect(literais('const d = `M${p.x.toFixed(2)},${p.y.toFixed(2)}`;')).toEqual([]);
  });

  it('a varredura PEGA o literal e IGNORA o comentário', () => {
    // Teste do teste, do mesmo jeito da varredura de template.
    const fake = `// a API recusa: comentário\nconst m = 'foi a API que recusou';`;
    expect(literais(fake).some((t) => PROIBIDOS[0].padrao.test(t))).toBe(true);
    expect(literais(`/** a API recusa */\nconst n = 1;`)).toEqual([]);
  });
});
