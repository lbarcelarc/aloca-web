/**
 * Contratos de contas de caixa — conferidos no código da API
 * (`accounts/dto/`), porque o Swagger está fechado em produção.
 *
 * Como no resto do projeto, todo valor monetário chega como string com escala
 * fixa. O front apresenta, nunca converte.
 */

export type AccountType = 'CHECKING' | 'SAVINGS' | 'CASH';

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
  id: string;
  name: string;
  type: AccountType;
  initialBalance: string;
  initialDate: string;
  archivedAt: string | null;
}

/** Conta COM o saldo derivado, como vem de `GET /accounts`. */
export interface Account {
  id: string;
  name: string;
  type: AccountType;
  /** Aceita negativo: conta corrente pode estar no cheque especial. */
  initialBalance: string;
  initialDate: string;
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
}

/** `GET /accounts/summary` — soma apenas as contas ATIVAS. */
export interface AccountsSummary {
  totalBalance: string;
  accountCount: number;
  generatedAt: string;
}

export interface CreateAccountPayload {
  name: string;
  type: AccountType;
  initialBalance: string;
  initialDate: string;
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
}

export const ACCOUNT_TYPES: ReadonlyArray<{ value: AccountType; label: string }> = [
  { value: 'CHECKING', label: 'Conta corrente' },
  { value: 'SAVINGS', label: 'Poupança' },
  { value: 'CASH', label: 'Dinheiro em espécie' },
];

export function accountTypeLabel(type: AccountType): string {
  return ACCOUNT_TYPES.find((item) => item.value === type)?.label ?? type;
}
