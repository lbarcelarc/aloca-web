/**
 * Contratos do fluxo de caixa — conferidos no Swagger e contra a API real
 * (as respostas não estão descritas no Swagger, só os DTOs de entrada).
 *
 * Como no resto do projeto, todo valor monetário chega como string com escala
 * fixa de 2 casas. O front apresenta, nunca converte — ver `shared/format/`.
 */

export type CashFlowType = 'INCOME' | 'EXPENSE';
export type TransactionStatus = 'PENDING' | 'PAID' | 'CANCELED';

export interface Category {
  id: string;
  name: string;
  /** Imutável após a criação: `PATCH /categories/{id}` só aceita nome, cor e ícone. */
  type: CashFlowType;
  color: string | null;
  icon: string | null;
  /**
   * Semeada no cadastro da conta. A API recusa excluí-la com 409 — o caminho
   * é arquivar, então a tela nem oferece a exclusão.
   */
  isDefault: boolean;
  /**
   * Quando foi arquivada, ou `null` se está ativa. Arquivada não aparece na
   * seleção de lançamento novo (a API nem a devolve sem `includeArchived`) e
   * continua valendo no histórico já lançado.
   */
  archivedAt: string | null;
}

export interface CreateCategoryPayload {
  name: string;
  type: CashFlowType;
  color?: string;
  icon?: string;
}

export interface UpdateCategoryPayload {
  name: string;
  color?: string;
  icon?: string;
}

/**
 * Uma transação — que também é uma parcela, quando `installmentTotal > 1`.
 *
 * O parcelamento verificado na API: `POST /transactions` com
 * `installmentTotal: 3` devolve três registros. **A raiz da série é a primeira
 * parcela**, não um registro-pai separado: a parcela 1 tem
 * `parentTransactionId: null` e é ela quem carrega `installmentPlanAmount`
 * (o total do plano); as parcelas 2..N apontam para o id da parcela 1 e têm
 * `installmentPlanAmount: null`.
 */
export interface Transaction {
  id: string;
  type: CashFlowType;
  status: TransactionStatus;
  amount: string;
  description: string;
  categoryId: string | null;
  /** Conta de onde o dinheiro sai ou para onde entra. Obrigatória desde o Bloco 3. */
  accountId: string;
  /**
   * Nome da categoria no momento do lançamento. Renomear a categoria **não**
   * altera lançamentos passados — exibir o nome histórico aqui é o
   * comportamento correto, não um dado defasado.
   */
  categoryNameSnapshot: string;
  competenceDate: string;
  dueDate: string;
  paidAt: string | null;
  parentTransactionId: string | null;
  installmentNumber: number;
  installmentTotal: number;
  /** Total do plano de parcelamento; só vem preenchido na primeira parcela. */
  installmentPlanAmount: string | null;
  notes: string | null;
}

export interface CreateTransactionPayload {
  type: CashFlowType;
  description: string;
  categoryId: string;
  /** Obrigatório desde o Bloco 3: sem ele a API responde 400. */
  accountId: string;
  /** Valor total do plano quando `installmentTotal > 1` — a API é quem divide. */
  amount: string;
  competenceDate: string;
  dueDate: string;
  installmentTotal?: number;
  notes?: string;
}

/** O que a API aceita alterar numa transação, e só enquanto ela está PENDING. */
export interface UpdateTransactionPayload {
  description?: string;
  categoryId?: string;
  /** Mover de conta é permitido; a API recusa se a conta destino estiver arquivada. */
  accountId?: string;
  amount?: string;
  dueDate?: string;
  notes?: string;
}

/**
 * Edição em lote da série. O conjunto de campos é menor de propósito: valor e
 * vencimento não entram, porque cada parcela tem os seus. A API aplica só nas
 * parcelas PENDING a partir da indicada — as já pagas nunca são tocadas.
 */
export interface UpdateTransactionSeriesPayload {
  description?: string;
  categoryId?: string;
  notes?: string;
}

/**
 * Totais do mês, agregados PELO BANCO — a razão de o endpoint existir é
 * justamente o front não poder somar dinheiro (ver CLAUDE.md).
 *
 * Duas regras que a tela precisa respeitar ao exibir:
 * - `total` é `pending + paid`. O cancelado vem no payload para poder ser
 *   mostrado, mas nunca entra na soma — lançamento cancelado não é dinheiro.
 * - cada parcela conta como uma linha, no mês de competência dela.
 */
export interface TransactionsSummaryTotals {
  pending: string;
  paid: string;
  /** Informativo: fora de `total`, de propósito. */
  canceled: string;
  total: string;
  count: { pending: number; paid: number; canceled: number };
}

/** Receitas menos despesas, na mesma abertura por status. */
export interface TransactionsSummaryBalance {
  pending: string;
  paid: string;
  total: string;
}

export interface TransactionsSummary {
  /** Primeiro dia do mês consultado, ou null quando o resumo cobre tudo. */
  referenceMonth: string | null;
  income: TransactionsSummaryTotals;
  expense: TransactionsSummaryTotals;
  balance: TransactionsSummaryBalance;
}

export interface TransactionFilters {
  /** Qualquer dia do mês desejado; a API filtra por competência. */
  month?: string;
  status?: TransactionStatus;
  type?: CashFlowType;
  categoryId?: string;
}

/**
 * Orçamento de uma categoria num mês. `spent` é calculado pela API em tempo
 * real a partir das transações do mês e **inclui as pendentes** — é o gasto
 * lançado, não o pago (verificado contra a produção).
 */
export interface Budget {
  id: string;
  categoryId: string;
  category: Category;
  referenceMonth: string;
  limitAmount: string;
  spent: string;
}

export interface UpsertBudgetPayload {
  categoryId: string;
  referenceMonth: string;
  limitAmount: string;
}
