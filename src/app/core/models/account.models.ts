/**
 * Contratos de contas de caixa — conferidos no código da API
 * (`accounts/dto/`), porque o Swagger está fechado em produção.
 *
 * Como no resto do projeto, todo valor monetário chega como string com escala
 * fixa. O front apresenta, nunca converte.
 */

export type AccountType = 'CHECKING' | 'SAVINGS' | 'CASH' | 'CREDIT_CARD';

/** Cartão tem fatura; conta de caixa não. É o que decide rota, tela e sinal. */
export function isCreditCard(account: { type: AccountType }): boolean {
  return account.type === 'CREDIT_CARD';
}

/**
 * O que ficou de FORA do saldo por ser anterior ao saldo inicial.
 *
 * A API devolve isso em toda conta, e a tela MOSTRA quando `count > 0`. É
 * dinheiro que aparece na lista de lançamentos e não aparece no saldo —
 * esconder a diferença faria o saldo parecer errado sem explicação.
 */
export interface DisregardedBeforeInitialDate {
  count: number;
  /** Receitas menos despesas desses lançamentos; pode vir negativo. */
  net: string;
}

/**
 * A conta como as rotas de ESCRITA a devolvem: sem os campos derivados.
 *
 * `POST /accounts`, `PATCH /accounts/:id`, `/archive` e `/unarchive` respondem
 * com a entidade crua — saldo custa varrer os lançamentos, e a API não faz
 * isso em resposta de escrita. Conferido contra a produção em 20/08/2026.
 */
export interface AccountEntity {
  id: number;
  name: string;
  type: AccountType;
  initialBalance: string;
  initialDate: string;
  archivedAt: string | null;
}

/** Conta COM o saldo derivado, como vem de `GET /accounts`. */
export interface Account {
  id: number;
  name: string;
  type: AccountType;
  /** Aceita negativo: conta corrente pode estar no cheque especial. */
  initialBalance: string;
  initialDate: string;
  /**
   * Dia do fechamento e do vencimento da fatura. Não nulos APENAS em
   * `CREDIT_CARD` — a API exige os dois no cartão e recusa os dois em conta
   * de caixa, com 400 nos dois sentidos.
   */
  closingDay?: number | null;
  dueDay?: number | null;
  /** Receitas PAGAS de `initialDate` em diante. */
  paidIncome: string;
  /** Despesas PAGAS de `initialDate` em diante. */
  paidExpense: string;
  /** Transferências PAGAS que entraram nesta conta, de `initialDate` em diante. */
  transfersIn: string;
  /** Transferências PAGAS que saíram desta conta, de `initialDate` em diante. */
  transfersOut: string;
  /**
   * `initialBalance + paidIncome + transfersIn - paidExpense - transfersOut`.
   * PENDING não entra (dinheiro que ainda não se moveu) e CANCELED nunca entra.
   */
  currentBalance: string;
  disregardedBeforeInitialDate: DisregardedBeforeInitialDate;
  archivedAt: string | null;
  /** Limite cadastrado do cartão. Null em conta de caixa e em cartão sem limite. */
  creditLimit?: string | null;
  /**
   * O uso do limite, ou `null`.
   *
   * ⚠️ **`null` NÃO pode virar zero nem barra vazia na tela.** Zero leria
   * "limite esgotado" e barra vazia leria "limite folgado" — duas mentiras em
   * direções opostas. `null` significa "não há limite cadastrado", e a
   * resposta certa é não desenhar barra nenhuma.
   */
  limit?: CardLimitUsage | null;
}

/**
 * O uso do limite do cartão.
 *
 * ⚠️ **`committed` NÃO é `creditCardDebt`, e a tela não pode trocar um pelo
 * outro.** O consolidado aplica um corte por data de saldo inicial que faz
 * sentido em conta de caixa e não faz em cartão: medido na API em
 * 02/09/2026, um cartão cadastrado hoje com compras anteriores aparecia com
 * dívida R$ 0,00 e R$ 1.800 em faturas abertas. `committed` é a soma das
 * faturas, que é o número que a barra precisa.
 *
 * ⚠️ **`usedPercent` já vem TRAVADO em 100** e é o único número desta
 * interface que não é dinheiro — é largura de barra. A porcentagem real está
 * em `usedPercentRaw`, e é ela que o texto usa quando há estouro.
 */
export interface CardLimitUsage {
  creditLimit: string;
  /** Quanto do limite está comprometido. É um PISO — ver `doesNotAnswer`. */
  committed: string;
  /** `creditLimit - committed`. Negativo quando estourou. */
  available: string;
  /** Largura da barra, 0 a 100, já travada. Geometria, não dinheiro. */
  usedPercent: number;
  /** A porcentagem sem trava, para o texto poder dizer o tamanho do estouro. */
  usedPercentRaw: number;
  /** Estado NORMAL, não erro: pode ser rotativo, limite novo ou cadastro velho. */
  overLimit: boolean;
  answers: string;
  /** Renderizar como veio. */
  doesNotAnswer: string;
}

/** `GET /accounts/summary` — soma apenas as contas ATIVAS. */
/**
 * Consolidado. Caixa e dívida de cartão vêm SEPARADOS e não se somam: um é o
 * que se tem, o outro é o que se deve. Somá-los produziria um "patrimônio
 * líquido de caixa" que ninguém pediu e que esconderia as duas respostas.
 *
 * `totalBalance` conta só contas de caixa desde o cartão existir.
 */
export interface AccountsSummary {
  totalBalance: string;
  accountCount: number;
  /** Soma da dívida dos cartões, em POSITIVO — o saldo da conta é negativo. */
  creditCardDebt: string;
  creditCardCount: number;
  generatedAt: string;
}

export interface CreateAccountPayload {
  name: string;
  type: AccountType;
  initialBalance: string;
  initialDate: string;
  /** Obrigatórios em CREDIT_CARD, recusados em conta de caixa. */
  closingDay?: number;
  dueDay?: number;
  /** Opcional em CREDIT_CARD, recusado em conta de caixa. Precisa ser > 0. */
  creditLimit?: string | null;
}

/**
 * `name` e `type` são sempre editáveis. `initialBalance` e `initialDate` só
 * enquanto a conta não tiver lançamento — depois disso a API responde 409, e
 * a correção certa é um lançamento de ajuste, não reescrever o ponto de
 * partida.
 */
export interface UpdateAccountPayload {
  name?: string;
  type?: AccountType;
  initialBalance?: string;
  initialDate?: string;
  closingDay?: number;
  dueDay?: number;
  /** `null` é significativo: LIMPA o limite. Ausente é "não mexe". */
  creditLimit?: string | null;
}

/**
 * Resposta do `PATCH /accounts/:id`.
 *
 * `closingRuleChangeWarning` vem quando o dia de fechamento muda: ele diz o
 * que mudou e — mais importante — o que NÃO mudou, porque lançamento já
 * existente não é reatribuído. Tratado como o `staleMonthsWarning` da série:
 * visível, nunca escondido.
 */
export interface AccountUpdateResult extends AccountEntity {
  closingRuleChangeWarning?: string;
}

export const ACCOUNT_TYPES: ReadonlyArray<{ value: AccountType; label: string }> = [
  { value: 'CHECKING', label: 'Conta corrente' },
  { value: 'SAVINGS', label: 'Poupança' },
  { value: 'CASH', label: 'Dinheiro em espécie' },
  { value: 'CREDIT_CARD', label: 'Cartão de crédito' },
];

export function accountTypeLabel(type: AccountType): string {
  return ACCOUNT_TYPES.find((item) => item.value === type)?.label ?? type;
}

/**
 * ---- fatura ----
 *
 * A CONVENÇÃO VIAJA COM O DADO, como o `answers` da série de patrimônio.
 * "Fatura de outubro" é ambíguo — pode ser a que fecha ou a que vence em
 * outubro, e as duas leituras diferem por um mês inteiro de compras. A tela
 * RENDERIZA o que a API manda; inferir aqui mostraria um mês de gastos no
 * lugar de outro sem nada acusar.
 */
export interface CardInvoiceConvention {
  identifiedBy: string;
  closingRule: string;
  isNot: string;
}

export interface CardInvoiceItem {
  id: number;
  description: string;
  type: 'EXPENSE' | 'INCOME';
  amount: string;
  /** Data da COMPRA: no cartão o dinheiro anda na hora, o pagamento é outro evento. */
  purchaseDate: string | null;
  categoryName: string | null;
  installmentNumber: number;
  installmentTotal: number;
}

export interface CardInvoice {
  accountId: number;
  accountName: string;
  /** Dia 1 do mês de VENCIMENTO — ver `convention`. */
  referenceMonth: string;
  closingDate: string;
  dueDate: string;
  closed: boolean;
  convention: CardInvoiceConvention;
  purchases: string;
  /**
   * Estorno é evento NOVO, nunca edição da compra original — e entra pela
   * data DELE, que pode cair numa fatura já fechada.
   */
  refunds: string;
  /** Compras menos estornos. Fica NEGATIVO quando o estorno supera as compras. */
  total: string;
  /** Transferências PAGAS recebidas pelo cartão com esta competência. */
  paid: string;
  remaining: string;
  items: CardInvoiceItem[];
}
