/**
 * Contratos do fluxo de caixa — conferidos no Swagger e contra a API real
 * (as respostas não estão descritas no Swagger, só os DTOs de entrada).
 *
 * Como no resto do projeto, todo valor monetário chega como string com escala
 * fixa de 2 casas. O front apresenta, nunca converte — ver `shared/format/`.
 */

export type CashFlowType = 'INCOME' | 'EXPENSE';

/**
 * O que a LINHA representa, que é um superconjunto do tipo da categoria.
 *
 * `TRANSFER` não é receita nem despesa: é o mesmo dinheiro mudando de conta.
 * Fica fora de todo total de receita/despesa e de todo relatório por
 * categoria — na API isso é por construção, não por filtro, porque os
 * agregados selecionam INCOME e EXPENSE e quem não é nenhum dos dois nunca
 * entra.
 *
 * Separado de `CashFlowType` de propósito: categoria continua sendo só de
 * receita ou despesa, e uma categoria de transferência não existe.
 */
export type TransactionKind = CashFlowType | 'TRANSFER';
export type TransactionStatus = 'PENDING' | 'PAID' | 'CANCELED';

export interface Category {
  id: number;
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
  id: number;
  type: TransactionKind;
  status: TransactionStatus;
  amount: string;
  description: string;
  categoryId: number | null;
  /**
   * Conta de onde o dinheiro sai ou para onde entra.
   *
   * **PODE SER NULA** desde a ponte com investimento: numa VENDA de ativo o
   * dinheiro entra numa conta e sai do investimento, que não é conta nenhuma.
   * O lado de fora do caixa é a ausência de conta mais o `operationId`.
   *
   *     Compra:  accountId = conta,  destinationAccountId = null
   *     Venda:   accountId = null,   destinationAccountId = conta
   *
   * Receita e despesa continuam sempre com conta — quem garante isso agora é
   * um CHECK no banco, não o tipo da coluna.
   */
  accountId: number | null;
  /**
   * Nome da categoria no momento do lançamento. Renomear a categoria **não**
   * altera lançamentos passados — exibir o nome histórico aqui é o
   * comportamento correto, não um dado defasado.
   *
   * **NULO em transferência**, que não tem categoria para congelar. Todo
   * ponto que exibe este campo precisa tratar o nulo: interpolar direto
   * mostraria célula vazia na primeira transferência criada.
   */
  categoryNameSnapshot: string | null;

  /**
   * A regra de recorrência que criou esta linha, quando houver.
   *
   * ⚠️ **A linha NÃO pertence à regra**, e é aí que ela difere da linha de
   * operação: a ocorrência é um lançamento comum em tudo — paga, edita,
   * cancela e exclui por aqui mesmo, sem 409.
   *
   * ⚠️ **`deletedAt` preenchido é estado NORMAL, não erro.** Encerrar a regra
   * apaga as ocorrências futuras pendentes e deixa as passadas em pé, com o
   * vínculo preservado de propósito — nulá-lo perderia "esta despesa era o
   * aluguel". A API carrega a regra com `withDeleted` justamente para que a
   * linha não perca a origem, e a tela mostra a origem como histórica.
   */
  recurrence?: { id: number; description: string; deletedAt: string | null } | null;

  /**
   * Conta de DESTINO, preenchida só em `TRANSFER` — nela, `accountId` é a
   * origem. A transferência é UM registro, não duas linhas: um evento, um
   * status, uma data de pagamento.
   */
  destinationAccountId: number | null;

  /**
   * A operação de investimento que gerou esta linha, quando houver.
   *
   * A linha PERTENCE À OPERAÇÃO: é imutável aqui, e toda escrita responde 409
   * apontando `/operations/:id`. Mexer nela por fora deixaria o saldo errado
   * em silêncio.
   */
  operationId: number | null;
  competenceDate: string;
  dueDate: string;
  paidAt: string | null;
  parentTransactionId: number | null;
  installmentNumber: number;
  installmentTotal: number;
  /** Total do plano de parcelamento; só vem preenchido na primeira parcela. */
  installmentPlanAmount: string | null;
  notes: string | null;
}

export interface CreateTransactionPayload {
  type: CashFlowType;
  description: string;
  categoryId: number;
  /** Obrigatório desde o Bloco 3: sem ele a API responde 400. */
  accountId: number;
  /** Valor total do plano quando `installmentTotal > 1` — a API é quem divide. */
  amount: string;
  competenceDate: string;
  dueDate: string;
  installmentTotal?: number;
  /**
   * Informado, o lançamento NASCE PAGO e já entra no saldo.
   *
   * Era um `PATCH /:id/pay` depois da criação, e entre as duas chamadas
   * havia uma janela real: falhando a segunda, sobrava um lançamento
   * pendente que ninguém pediu. A API passou a aceitar a data na criação
   * em 30/08/2026, e com isso a janela deixou de existir em vez de ser
   * declarada.
   */
  paidAt?: string;
  notes?: string;
}

/**
 * Transferência entre contas próprias. Endpoint e payload PRÓPRIOS
 * (`POST /transactions/transfer`), porque os campos são incompatíveis com os
 * de um lançamento: aqui não há categoria e não há parcelamento; lá o
 * `categoryId` é obrigatório.
 *
 * Nasce PENDING, a menos que `paidAt` seja informado: o dinheiro só troca de
 * conta no saldo quando a transferência está paga.
 */
export interface CreateTransferPayload {
  description: string;
  fromAccountId: number;
  /** Precisa ser diferente da origem — a API recusa com 400, e o banco também. */
  toAccountId: number;
  amount: string;
  competenceDate: string;
  dueDate: string;
  /**
   * Informado, o lançamento NASCE PAGO e já entra no saldo.
   *
   * Era um `PATCH /:id/pay` depois da criação, e entre as duas chamadas
   * havia uma janela real: falhando a segunda, sobrava um lançamento
   * pendente que ninguém pediu. A API passou a aceitar a data na criação
   * em 30/08/2026, e com isso a janela deixou de existir em vez de ser
   * declarada.
   */
  paidAt?: string;
  notes?: string;
}

/**
 * Compra no cartão de crédito. Rota e payload PRÓPRIOS
 * (`POST /transactions/card-purchase`), porque os campos são incompatíveis
 * com os de um lançamento comum: aqui existe `purchaseDate` e são RECUSADOS
 * `competenceDate` e `dueDate` — os dois derivam da regra de fechamento do
 * cartão, e aceitá-los criaria dois estados capazes de discordar sobre em
 * qual fatura a compra caiu.
 *
 * A resposta é um ARRAY: uma linha por parcela, todas já PAID.
 */
export interface CreateCardPurchasePayload {
  /**
   * `EXPENSE` é compra; `INCOME` é ESTORNO — evento NOVO, nunca edição da
   * compra original.
   *
   * Ele cai na fatura da sua PRÓPRIA data, pela mesma regra de fechamento da
   * compra, e não na fatura aberta: medido em 24/08/2026 com fechamento 25,
   * estorno em 20/08 foi para a fatura de setembro e em 26/08 para a de
   * outubro. Exige categoria de RECEITA (400 com a de despesa).
   */
  type: CashFlowType;
  description: string;
  categoryId: number;
  /** Precisa ser conta `CREDIT_CARD` — conta de caixa é recusada com 400. */
  accountId: number;
  /** Valor total da compra, ou do plano quando parcelada. */
  amount: string;
  purchaseDate: string;
  installmentTotal?: number;
  notes?: string;
}

/** O que a API aceita alterar numa transação, e só enquanto ela está PENDING. */
export interface UpdateTransactionPayload {
  description?: string;
  categoryId?: number;
  /** Mover de conta é permitido; a API recusa se a conta destino estiver arquivada. */
  accountId?: number;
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
  categoryId?: number;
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
  /**
   * Transferências do mês, FORA de `balance` de propósito: elas não somam nem
   * subtraem do resultado do mês, porque o dinheiro não entrou nem saiu do
   * conjunto de contas — só mudou de lugar.
   */
  transfers: TransactionsSummaryTotals;
  /** Ver `TransactionsSummaryByCategory`. Sempre presente. */
  byCategory: TransactionsSummaryByCategory;
}

/**
 * Uma fatia do gasto do mês.
 *
 * **A identidade é `key`, NUNCA `categoryId`.** O id vem nulo em toda fatia
 * cuja categoria não existe mais, e pode haver mais de uma delas na mesma
 * resposta — usar o id como chave de `@for` colapsaria duas fatias diferentes
 * numa só, que é justamente o que a API se deu ao trabalho de não fazer.
 */
export interface TransactionsSummaryCategorySlice {
  /** `cat:<id>` para categoria viva, `orphan:<nome>` para a que não existe mais. */
  key: string;
  categoryId: number | null;
  name: string;
  color: string | null;
  icon: string | null;
  /**
   * Categoria arquivada. Ela ENTRA no gasto do mês: arquivar impede lançamento
   * novo e não apaga o passado. A tela pode marcá-la, nunca escondê-la — sem
   * ela a barra deixa de somar o total.
   */
  archived: boolean;
  /** A categoria foi excluída e `name` é o nome congelado no lançamento. */
  orphaned: boolean;
  totals: TransactionsSummaryTotals;
}

/**
 * Decomposição de `expense` por categoria, com a conferência de que as partes
 * fecham com o total.
 *
 * **`closes` não é decoração, e a tela precisa respeitá-lo.** `sum` e
 * `expenseTotal` saem de duas agregações independentes no banco; `false`
 * significa defeito de servidor, e desenhar a barra empilhada nesse estado
 * seria afirmar uma proporção que não existe.
 *
 * A lista NÃO é truncada pela API. Agrupar as menores numa fatia "Outras" é
 * decisão de TELA, e só vale enquanto o valor agrupado continuar somado —
 * esconder cauda é o mesmo defeito que o top-N no servidor teria.
 */
export interface TransactionsSummaryByCategory {
  /** Ordenadas por `totals.total` decrescente, desempate por nome. */
  categories: TransactionsSummaryCategorySlice[];
  sum: string;
  expenseTotal: string;
  difference: string;
  closes: boolean;
  answers: string;
  /** Ressalvas que viajam com o dado — renderizar como vieram. */
  doesNotAnswer: string;
}

export interface TransactionFilters {
  /** Qualquer dia do mês desejado; a API filtra por competência. */
  month?: string;
  status?: TransactionStatus;
  type?: CashFlowType;
  categoryId?: number;
  /**
   * Recorte por conta. Traz o que saiu dela e o que entrou nela, inclusive as
   * transferências em que ela é o outro lado.
   */
  accountId?: number;
}

/**
 * Orçamento de uma categoria num mês. `spent` é calculado pela API em tempo
 * real a partir das transações do mês e **inclui as pendentes** — é o gasto
 * lançado, não o pago (verificado contra a produção).
 */
export interface Budget {
  id: number;
  categoryId: number;
  category: Category;
  referenceMonth: string;
  limitAmount: string;
  /**
   * Gasto do mês nesta categoria. Desde 10/09/2026 soma SÓ despesa,
   * selecionando o tipo — antes somava tudo que não fosse cancelado, e
   * discordava do `byCategory` do resumo, que já selecionava.
   *
   * ⚠️ **Em mês FUTURO isto é gasto PREVISTO**, não gasto acontecido: a
   * regra de recorrência materializa as ocorrências até o horizonte, e
   * parcela futura sempre esteve lá. O número é o mesmo; a pergunta é
   * outra, e a tela precisa dizer qual.
   */
  spent: string;
  /**
   * O que o gasto NÃO responde, escrito pela API. Renderizar como veio —
   * a frase é a MESMA do `byCategory`, de propósito: os dois são a mesma
   * conta, e textos diferentes fariam a tela parecer ter duas.
   */
  doesNotAnswer: string;
  /**
   * Só em orçamento HERDADO sobre categoria de receita, que a API não
   * cria mais. Ausente é o caso normal — o campo existe porque zerar
   * calado pareceria orçamento folgado, que é a leitura oposta.
   */
  unsupportedCategory?: string;
}

export interface UpsertBudgetPayload {
  categoryId: number;
  referenceMonth: string;
  limitAmount: string;
}
