/**
 * Glossário: a definição de cada termo do assunto, num lugar só.
 *
 * O app fala de preço médio, custódia, DARF e tabela regressiva porque a
 * realidade é essa — esconder o vocabulário deixaria a tela mentirosa. O que
 * dá para fazer é não obrigar ninguém a já saber: o termo aparece na frase,
 * sublinhado, e a definição abre ali mesmo (ver `term.component.ts`).
 *
 * REGRA: definição mora AQUI, e só aqui. Antes disso, "custódia" tinha três
 * redações em três telas. Uma definição, um texto, todas as telas.
 *
 * Como escrever uma definição:
 * - uma a três frases, na voz do app: direta, sem vender, sem apelido;
 * - diz o que É, e depois a consequência prática de não saber;
 * - nunca simplifica ao ponto de ficar errado. Se o conceito é complicado,
 *   ele é explicado bem — não é trocado por uma versão fácil e falsa.
 */
export interface GlossaryEntry {
  /** Como o termo aparece na frase, se quem chama não passar outro texto. */
  term: string;
  definition: string;
}

export const GLOSSARY = {
  'preco-medio': {
    term: 'preço médio',
    definition:
      'Quanto, em média, cada cota te custou — o total pago dividido pela ' +
      'quantidade que você tem. Comprar mais caro sobe o preço médio, comprar ' +
      'mais barato desce; vender não muda o preço médio do que sobrou. É a ' +
      'partir dele que o imposto sobre o lucro é calculado quando você vende.',
  },
  custodia: {
    term: 'custódia',
    definition:
      'A quantidade que você tem de um ativo numa corretora específica. Vender ' +
      'mais do que isso é recusado, mesmo que você tenha o restante em outra ' +
      'corretora — para o imposto e para a venda, cada corretora conta separado.',
  },
  corretora: {
    term: 'corretora',
    definition:
      'Onde o investimento está guardado de fato: XP, Rico, Nubank, Binance. É ' +
      'um cadastro do app, e não uma integração — nada é buscado na corretora, ' +
      'você é quem registra o que tem.',
  },
  ativo: {
    term: 'ativo',
    definition:
      'Cada papel que você tem: uma ação (PETR4), um BDR (AAPL34) ou uma cripto ' +
      '(BTC). No app o ativo é cadastrado uma vez e reaproveitado em todas as ' +
      'operações — ticker e classe não mudam depois.',
  },
  carteira: {
    term: 'carteira',
    definition:
      'Um jeito de separar o patrimônio por intenção: reserva, aposentadoria, o ' +
      'que fizer sentido. Não é onde o dinheiro está — quem guarda o papel é a ' +
      'corretora —, então mover algo entre carteiras não é evento financeiro.',
  },
  competencia: {
    term: 'competência',
    definition:
      'O mês a que o lançamento pertence, que nem sempre é o mês em que o ' +
      'dinheiro sai. A compra de dezembro que você paga na fatura de janeiro é ' +
      'competência de dezembro: é ali que ela conta no seu mês.',
  },
  aporte: {
    term: 'aporte',
    definition:
      'Dinheiro novo que entra nos investimentos. Bonificação e desdobramento ' +
      'não são aporte: neles a quantidade muda sem você ter colocado nada.',
  },
  'alvo-alocacao': {
    term: 'alvo de alocação',
    definition:
      'Quanto do patrimônio você quer em cada classe ou ativo. A simulação ' +
      'compara o alvo com o que você tem e diz onde aportar para se aproximar ' +
      'dele — nunca sugere venda.',
  },
  darf: {
    term: 'DARF',
    definition:
      'A guia usada para pagar imposto federal. Em investimentos ninguém desconta ' +
      'por você: quando há imposto sobre a venda, você mesmo emite e paga até o ' +
      'último dia útil do mês seguinte. O app calcula o valor, mas não emite nem ' +
      'paga a guia.',
  },
  iof: {
    term: 'IOF',
    definition:
      'Imposto que incide sobre o rendimento de uma aplicação resgatada em menos ' +
      'de 30 dias. Ele começa altíssimo, cai a cada dia e some no 30º. Não é ' +
      'imposto de renda e não entra em nenhum total de IR.',
  },
  'tabela-regressiva': {
    term: 'tabela regressiva',
    definition:
      'A alíquota de imposto de renda da renda fixa cai conforme o dinheiro fica ' +
      'aplicado: 22,5% até 180 dias, 20% até 360, 17,5% até 720 e 15% acima ' +
      'disso. Conta dias corridos entre a aplicação e o resgate.',
  },
  indexador: {
    term: 'indexador',
    definition:
      'O que define o rendimento do papel: um percentual do CDI, a inflação ' +
      '(IPCA) mais uma taxa, ou uma taxa fixa combinada na hora da aplicação ' +
      '(prefixado).',
  },
  'swing-day': {
    term: 'swing trade e day trade',
    definition:
      'Day trade é comprar e vender o mesmo ativo no mesmo dia; qualquer outra ' +
      'venda é swing trade. São apurados separadamente, têm alíquotas diferentes ' +
      '(20% e 15%), e o prejuízo de um não abate o lucro do outro.',
  },
  isencao: {
    term: 'isenção mensal',
    definition:
      'Vender até R$ 20 mil em ações e BDRs num mês é isento de imposto sobre o ' +
      'lucro — em cripto o limite é R$ 35 mil. O limite é sobre o total vendido ' +
      'no mês, não sobre o lucro, e day trade nunca é isento.',
  },
  'prejuizo-compensar': {
    term: 'prejuízo a compensar',
    definition:
      'Prejuízo de um mês abate o lucro dos meses seguintes, dentro da mesma ' +
      'modalidade. Não vence e não se perde na virada do ano.',
  },
  bdr: {
    term: 'BDR',
    definition:
      'Recibo negociado na B3 que representa a ação de uma empresa estrangeira. ' +
      'Para o imposto de renda segue as mesmas regras das ações brasileiras.',
  },
} as const satisfies Record<string, GlossaryEntry>;

export type GlossaryKey = keyof typeof GLOSSARY;
