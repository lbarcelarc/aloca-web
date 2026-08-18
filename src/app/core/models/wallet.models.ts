/**
 * Contratos de carteira — conferidos no Swagger e contra a API real.
 *
 * Carteira é eixo **organizacional**: um pote de intenção ("Reserva de
 * emergência", "Aposentadoria"), não um lugar onde o dinheiro está. Onde o
 * papel está de fato depositado é o custodiante. Uma carteira reúne ativos de
 * várias corretoras, e mover uma posição entre carteiras não é evento
 * financeiro — não gera imposto, não altera preço médio, não movimenta nada.
 */

export interface Wallet {
  id: string;
  name: string;
  /** A carteira Principal, criada no registro. A API recusa removê-la. */
  isDefault: boolean;
  /**
   * Patrimônio da carteira. Só vem em `GET /wallets?includeTotals=true`;
   * `undefined` nas demais leituras.
   *
   * **Base mista, documentada no Swagger:** posições entram a CUSTO (o que foi
   * pago) e renda fixa a valor de mercado-modelo (principal + juros compostos
   * até hoje). Não é valor de mercado da carteira — a API não tem cotação — e
   * a tela precisa dizer isso onde o número aparece.
   */
  totalValue?: string;
}

/**
 * Vínculo entre uma posição (ativo + custodiante) e a carteira dela.
 *
 * Cada par ativo+custodiante aparece **no máximo uma vez** em toda a lista: uma
 * posição pertence a exatamente uma carteira, e a API recusa dividi-la.
 *
 * Só traz ids — quantidade, preço médio e custo vêm de `GET /portfolio/positions`,
 * cruzado localmente por (assetId, custodianId).
 */
export interface WalletAssignment {
  id: string;
  assetId: string;
  custodianId: string;
  walletId: string;
}

export interface TransferPositionPayload {
  assetId: string;
  custodianId: string;
  targetWalletId: string;
}
