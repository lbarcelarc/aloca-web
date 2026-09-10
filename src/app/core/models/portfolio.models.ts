/**
 * Contratos da carteira — conferidos no Swagger e contra a API real.
 *
 * Todo valor numérico chega como string com escala fixa (decisão do backend):
 * quantidade e preço com 8 casas, dinheiro com 2. O front apresenta, nunca
 * converte — ver `shared/pipes/`.
 */

export type AssetClass = 'ACAO' | 'BDR' | 'CRIPTO' | 'RENDA_FIXA';

export interface Asset {
  id: number;
  ticker: string;
  name: string;
  /** Imutável após a criação: `PATCH /assets/{id}` só aceita nome e moeda. */
  class: AssetClass;
  currency: string;
  createdAt?: string;
}

export interface CreateAssetPayload {
  ticker: string;
  name: string;
  class: AssetClass;
  currency: string;
}

/** O que a API aceita alterar em um ativo. Ticker e classe ficam de fora. */
export interface UpdateAssetPayload {
  name: string;
  currency: string;
}

export interface Custodian {
  id: number;
  name: string;
  createdAt?: string;
}

export type OperationType =
  'BUY' | 'SELL' | 'SPLIT' | 'REVERSE_SPLIT' | 'BONUS' | 'DIVIDEND' | 'JCP';

/**
 * O movimento de caixa que a operação gerou, quando `cashAccountId` foi
 * informado. Vem na resposta da criação; `null` quando a operação não tocou
 * no caixa.
 *
 * `amount` é o DESEMBOLSO REAL, com taxas — por isso difere da base de custo
 * da posição, que a API calcula à parte.
 */
export interface CashMovement {
  transactionId: number;
  accountId: number;
  direction: 'DEBIT' | 'CREDIT';
  /**
   * O TIPO da linha em Lançamentos.
   *
   * `TRANSFER` em compra e venda — o mesmo dinheiro mudando de lugar dentro do
   * patrimônio, e por isso fora de todo total de receita e despesa. `INCOME`
   * em dividendo e JCP: o caixa está FORA do patrimônio, então o provento
   * atravessa a fronteira para dentro dele e É receita do mês.
   */
  kind: 'TRANSFER' | 'INCOME';
  amount: string;
  /**
   * Quando o dinheiro andou. Em compra e venda é a data da operação; em
   * provento é a data de PAGAMENTO, que pode ser de outro mês que a data-ex.
   */
  paidAt: string;
}

export interface Operation {
  id: number;
  assetId: number;
  custodianId: number;
  type: OperationType;
  operationDate: string;
  quantity: string | null;
  unitPrice: string | null;
  fees: string | null;
  splitRatioFrom: number | null;
  splitRatioTo: number | null;
  bonusQuantity: string | null;
  /** Preenchido só quando a operação moveu caixa. */
  cashMovement?: CashMovement | null;
  bonusCostValue: string | null;
  totalAmount: string | null;
  notes: string | null;
  /**
   * Lote de importação a que a operação pertence, quando veio da B3.
   *
   * Importa para a tela porque `DELETE /imports/:id` remove as operações do
   * lote — e a EDIÇÃO DESVINCULA: corrigir quantidade, preço, taxas, data ou
   * a conta de caixa de uma linha importada zera este campo, e o desfazer do
   * lote deixa de removê-la. O valor gravado passou a ser o que a pessoa
   * digitou, não o que o arquivo dizia.
   */
  importBatchId?: number | null;
  /**
   * Só na RESPOSTA de criação, e só em provento: a pergunta sobre custódia
   * zerada na data-ex. Ver `UpdateOperationResult.custodyHint`.
   */
  custodyHint?: string;
}

/**
 * Campos enviados em `POST /operations`. Quais são obrigatórios depende do
 * `type` — a tabela está em `operations/operation-fields.ts`.
 *
 * `splitRatioFrom`/`splitRatioTo` são os únicos numéricos: a API os declara
 * como `number`, enquanto quantidade e dinheiro são string.
 */
export interface CreateOperationPayload {
  type: OperationType;
  assetId: number;
  custodianId: number;
  operationDate: string;
  quantity?: string;
  unitPrice?: string;
  fees?: string;
  /**
   * Conta de caixa envolvida. OPCIONAL — sem ela a operação não toca no
   * caixa, que é o que permite a quem usa só a carteira seguir usando.
   *
   * Só vale em BUY/SELL: dividendo e JCP respondem 400, porque provento é
   * dinheiro NOVO e não o mesmo dinheiro mudando de lugar.
   *
   * O nome é `cashAccountId`, e não "origem", porque numa VENDA a conta é o
   * DESTINO — "origem" seria mentira em metade dos casos.
   */
  cashAccountId?: number;
  /**
   * Só em DIVIDEND/JCP, e recusado nos outros tipos com 400. Quando o dinheiro
   * entrou na conta. Omitido, vale `operationDate` (a data-ex).
   *
   * As duas datas servem consumidores diferentes e podem cair em meses
   * diferentes: o ganho do mês conta na DATA-EX (é nela que o preço cai), e o
   * saldo da conta muda no PAGAMENTO.
   */
  paymentDate?: string;
  splitRatioFrom?: number;
  splitRatioTo?: number;
  bonusQuantity?: string;
  bonusCostValue?: string;
  totalAmount?: string;
  notes?: string;
}

/**
 * Corpo de `PATCH /operations/:id`.
 *
 * ESCOPO ESTREITO por decisão da API: só o que é erro de registro sobre um
 * fato que aconteceu uma vez. Ativo, corretora e tipo são RECUSADOS com 400 e
 * a razão escrita — o par (ativo, corretora) é a chave da custódia e do preço
 * médio, e movê-lo reescreveria dois ledgers de uma vez. Corretora errada se
 * corrige excluindo e registrando de novo.
 *
 * A ARMADILHA DO CONTRATO ESTÁ NO `null`, e ela mora nesta interface: em
 * `fees`, `notes` e `cashAccountId`, `null` LIMPA o campo e AUSENTE é "não
 * mexe". As duas coisas são diferentes e a diferença é destrutiva: mandar
 * `cashAccountId: null` porque o formulário tinha um `select` vazio APAGA a
 * transferência vinculada e muda o saldo da conta — em silêncio, porque a
 * edição "deu certo". Por isso o `?` e o `| null` convivem aqui, e por isso o
 * formulário compara com o valor original antes de incluir cada chave.
 */
export interface UpdateOperationPayload {
  quantity?: string;
  unitPrice?: string;
  /** `null` zera as taxas. Muda o preço médio E o valor do movimento de caixa. */
  fees?: string | null;
  /**
   * Em provento, é a DATA-EX — e corrigi-la NÃO move o crédito na conta: o
   * dinheiro entrou no dia em que entrou. É a regra OPOSTA à de compra e
   * venda, onde mover a data move a data em que o dinheiro andou.
   */
  operationDate?: string;
  /** Só em provento. Move as três datas do crédito, e com elas o mês do saldo. */
  paymentDate?: string;
  notes?: string | null;
  /** Informar CRIA ou MOVE o movimento; `null` REMOVE; ausente mantém. */
  cashAccountId?: number | null;
}

/**
 * O que aconteceu com a transferência vinculada nesta edição.
 *
 * `NONE` (não tinha e continua sem) e `UNCHANGED` (tinha, e nada a afetou)
 * são estados diferentes de propósito: um diz que não há ponte com o caixa, o
 * outro que a ponte existe e ficou como estava.
 */
export type CashMovementChange = 'NONE' | 'CREATED' | 'UPDATED' | 'REMOVED' | 'UNCHANGED';

/**
 * Resposta de `PATCH /operations/:id` — NÃO é a operação crua.
 *
 * A edição tem consequência fora do ledger, e nenhuma delas é inferível do
 * objeto editado: o caixa mudou (ou não), a série de patrimônio ficou
 * obsoleta, a apuração do ano pode ter mudado, e a linha pode ter deixado de
 * pertencer ao lote de importação. Engolir esses campos devolve exatamente a
 * divergência silenciosa que a feature existe para evitar.
 */
export interface UpdateOperationResult {
  operation: Operation;
  cashMovementChange: CashMovementChange;
  detachedFromImportBatch: boolean;
  /** Mesma forma do `staleMonthsWarning` da série: avisa e NÃO regrava nada. */
  snapshotStaleWarning?: string;
  /** Um DARF já emitido pode ter mudado. Também não regrava nada. */
  taxAssessmentWarning?: string;
  /**
   * PERGUNTA sobre um provento cuja data-ex cai sobre custódia zero naquele
   * par — nunca um diagnóstico, porque as duas leituras dão o mesmo número: a
   * data-ex pode estar errada, ou o papel podia estar em outra corretora.
   *
   * AUSENTE quando não há o que conferir. Não é `null`: um campo que sempre
   * vem treina a ignorar.
   */
  custodyHint?: string;
}

/** Posição consolidada: `GET /portfolio/positions` já traz asset e custodian. */
/**
 * COMO a linha foi valorizada. São DOIS valores por posição (a classe tem
 * quatro — ver `ClassValuation`), e a distinção existe porque uma posição ou
 * tem cotação ou não tem; uma CLASSE pode ter as duas coisas dentro.
 */
export type PositionValuation = 'MARKET' | 'COST';

export interface Position {
  quantity: string;
  avgPrice: string;
  totalCost: string;
  asset: Asset;
  custodian: Custodian;

  /**
   * Valor a preço de mercado, ou **`null` quando não há cotação**.
   *
   * `null` NÃO É ZERO, e a diferença é a tela inteira: zero faria o
   * patrimônio encolher sem nada ter sido vendido. A posição é FATO DO
   * LEDGER — existe porque houve compra — então a linha continua na lista
   * mostrando o `totalCost`, com a marca de sem cotação.
   */
  marketValue: string | null;

  /** Preço unitário usado, ou `null`. */
  marketPrice: string | null;

  /**
   * Quando o **PREGÃO** negociou esse preço — não quando a API perguntou.
   *
   * Numa segunda de manhã é sexta, e é isso que diz o quão velho o número
   * é. A tela exibe a DATA; escrever "atualizado agora" transformaria a
   * idade do dado em frescor inventado.
   */
  priceAsOf: string | null;

  valuation: PositionValuation;

  /**
   * Preenchido só em `COST`: por que não há preço, em texto DA API.
   *
   * A tela renderiza o que veio. Inventar a frase aqui faria a explicação
   * divergir da razão real no dia em que a API distinguir "provedor fora do
   * ar" de "papel desconhecido".
   */
  valuationReason: string | null;

  /**
   * Suspeita de evento corporativo não importado — ou `null`, que é o caso
   * NORMAL e o único quando não há cotação.
   *
   * `null` não é um estado a explicar: a esmagadora maioria das linhas não
   * tem hint, e uma tela que dissesse "sem suspeitas" transformaria silêncio
   * em ruído.
   */
  corporateEventHint: CorporateEventHint | null;

  /**
   * Quanto a posição PAGOU nos últimos doze meses fechados, sobre o que ela
   * custou. `null` quando nenhum provento foi lançado — ver `YieldOnCost`.
   */
  yieldOnCost: YieldOnCost | null;
}

/**
 * A suspeita, e ela é uma PERGUNTA — nunca um diagnóstico.
 *
 * A mesma razão sai de um desdobramento não lançado e de uma queda de
 * verdade, e o número NÃO distingue os dois: só o histórico do papel, que o
 * sistema não tem. Por isso `question` já vem interrogativa da API, com a
 * explicação alternativa dentro, e é renderizada como veio — mesma regra do
 * `answers` da série e do `valuationReason`.
 *
 * `ratio` e `compatibleSplit` existem para quem quiser conferir a conta;
 * quem escreve a frase é a API.
 */
export interface CorporateEventHint {
  /** `avgPrice / marketPrice`, arredondada: `"2.00"`. */
  ratio: string;
  /** O desdobramento compatível, na notação da B3: `"1:2"`. */
  compatibleSplit: string;
  /** O texto, sempre interrogativo. Renderizado como veio. */
  question: string;
}

export interface OperationFilters {
  assetId?: number;
  custodianId?: number;
  type?: OperationType;
}

/**
 * O QUE A POSIÇÃO PAGOU, sobre o que ela custou.
 *
 * ⚠️ **ISTO NÃO É A VARIAÇÃO POR POSIÇÃO, QUE CONTINUA RECUSADA.** Quem ler
 * "RECUSADA POR EXTENSÃO" no CLAUDE.md vai achar que cobre este número, e não
 * cobre: lá é `valor / custo − 1`, que precisa de COTAÇÃO e em que o provento
 * CONTAMINA a razão; aqui é `proventos / custo`, com os dois termos sendo fato
 * de ledger e o provento sendo o NUMERADOR. A tabela dos quatro eixos está no
 * CLAUDE.md, em "Yield on cost NÃO é a variação por posição".
 *
 * ⚠️ **`null` quando nenhum provento foi lançado — a tela NÃO desenha 0%.**
 * Zero seria uma afirmação sobre o papel ("este não paga nada"), e o app não
 * sabe se a empresa não pagou ou se a pessoa não lançou.
 *
 * ⚠️ **`percent` passa de 100** quando a posição já pagou mais do que custou.
 * Não é erro, e nada é travado.
 */
export interface YieldOnCost {
  /** A janela, em texto pronto. Renderize; não escreva a sua. */
  windowLabel: string;
  /** O que a posição pagou na janela. Fato de ledger; sai sempre. */
  receivedTotal: string;
  /** O yield sobre o custo, em %. Nulo com a razão em `refusedBecause`. */
  percent: string | null;
  /** Frase pronta da API. Nula quando `percent` existe. */
  refusedBecause: string | null;
  /**
   * O que o número NÃO responde. Presente SEMPRE, inclusive com taxa.
   *
   * ⚠️ O vazamento do provento é DIRETO aqui: ele É o numerador, então cada
   * provento não lançado desconta na razão exata dele. E o JCP entra LÍQUIDO.
   */
  doesNotAnswer: string;
}
