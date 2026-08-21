/**
 * Contratos da carteira — conferidos no Swagger e contra a API real.
 *
 * Todo valor numérico chega como string com escala fixa (decisão do backend):
 * quantidade e preço com 8 casas, dinheiro com 2. O front apresenta, nunca
 * converte — ver `shared/pipes/`.
 */

export type AssetClass = 'ACAO' | 'BDR' | 'CRIPTO' | 'RENDA_FIXA';

export interface Asset {
  id: string;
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
  id: string;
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
  transactionId: string;
  accountId: string;
  direction: 'DEBIT' | 'CREDIT';
  amount: string;
  paidAt: string;
}

export interface Operation {
  id: string;
  assetId: string;
  custodianId: string;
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
  assetId: string;
  custodianId: string;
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
  cashAccountId?: string;
  splitRatioFrom?: number;
  splitRatioTo?: number;
  bonusQuantity?: string;
  bonusCostValue?: string;
  totalAmount?: string;
  notes?: string;
}

/** Posição consolidada: `GET /portfolio/positions` já traz asset e custodian. */
export interface Position {
  quantity: string;
  avgPrice: string;
  totalCost: string;
  asset: Asset;
  custodian: Custodian;
}

export interface OperationFilters {
  assetId?: string;
  custodianId?: string;
  type?: OperationType;
}
