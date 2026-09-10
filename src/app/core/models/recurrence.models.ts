import { CashFlowType } from './cash-flow.models';

/**
 * Contratos do lançamento recorrente (Bloco 5 da API), conferidos contra a
 * API real em 10/09/2026.
 *
 * O que a REGRA é, e por que ela não é um lançamento que se repete: a API
 * mediu que reusar o vínculo de parcelamento faria apagar a regra apagar as
 * ocorrências JÁ PAGAS junto. A regra tem tabela própria, e as ocorrências
 * são lançamentos comuns em tudo — pagam, editam, cancelam e excluem pelas
 * telas de sempre.
 */

/** Regra só de receita ou despesa: não existe transferência recorrente. */
export type RecurrenceKind = CashFlowType;

/**
 * Passo entre ocorrências, em MESES. A API aceita só estes dois — semanal e
 * quinzenal não cabem, porque o passo delas não é mês nenhum e a competência
 * é mensal em todo o resto do produto.
 */
export type RecurrenceInterval = 1 | 12;

/**
 * Até onde a série foi materializada, e por quê.
 *
 * ⚠️ O `months` é PROVISÓRIO na API, com o critério escrito: "até onde alguma
 * tela existente consegue pedir". A tela lê o número do payload em vez de
 * escrevê-lo — recalibrar o horizonte lá não pode exigir deploy aqui.
 */
export interface RecurrenceHorizon {
  months: number;
  /** Última competência já gerada, ou `null` se a regra ainda não gerou. */
  materializedThrough: string | null;
  criterion: string;
  provisional: true;
}

export interface RecurrenceRule {
  id: number;
  type: RecurrenceKind;
  description: string;
  categoryId: number;
  accountId: number;
  amount: string;
  intervalMonths: number;
  /** Data da primeira ocorrência, e âncora de todas as outras. */
  startDate: string;
  /** Nulo em regra de CARTÃO, onde o vencimento sai do fechamento da fatura. */
  firstDueDate: string | null;
  /** Fim por DATA. Nunca preenchido junto com `maxOccurrences`. */
  endDate: string | null;
  /** Fim por CONTAGEM. */
  maxOccurrences: number | null;
  /**
   * Quando a regra parou de gerar sozinha, e a razão.
   *
   * ⚠️ **Regra suspensa que não aparece na tela é o pior caso desta
   * feature**: ela parou, nada avisa, e a falta de um lançamento não chama
   * atenção como a presença chamaria. A retomada é ato explícito.
   */
  suspendedAt: string | null;
  suspendedReason: string | null;
  notes: string | null;
  deletedAt: string | null;
  horizon: RecurrenceHorizon;
  answers: string;
  doesNotAnswer: string;
}

export interface CreateRecurrencePayload {
  type: RecurrenceKind;
  description: string;
  categoryId: number;
  accountId: number;
  amount: string;
  intervalMonths: RecurrenceInterval;
  startDate: string;
  /** Obrigatório em conta de caixa; RECUSADO com 400 em cartão. */
  firstDueDate?: string;
  endDate?: string;
  maxOccurrences?: number;
  notes?: string;
}

/**
 * `null` em `endDate`, `maxOccurrences` e `notes` é LIMPAR — nos dois
 * primeiros, limpar é tornar a regra sem fim. Ausente é "não mexe".
 */
export interface UpdateRecurrencePayload {
  amount?: string;
  description?: string;
  categoryId?: number;
  endDate?: string | null;
  maxOccurrences?: number | null;
  notes?: string | null;
}

/** O que a edição alcançou nas ocorrências que já existiam. */
export interface RecurrenceSeriesChange {
  updatedOccurrences: number;
  fromCompetence: string;
  removedBeyondEnd: number;
}

export type RecurrenceUpdateResult = RecurrenceRule & {
  seriesChange: RecurrenceSeriesChange;
};

/**
 * O recibo da exclusão. A API responde 200 com corpo, e não 204, porque sem
 * lixeira e sem desfazer o que a resposta não disser ninguém pergunta depois.
 */
export interface RecurrenceDeletionReceipt {
  deletedAt: string;
  rule: { id: number; description: string };
  removedOccurrences: number;
  keptOccurrences: number;
  answers: string;
  doesNotAnswer: string;
}
