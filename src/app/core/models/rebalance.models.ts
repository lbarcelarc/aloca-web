import { AssetClass } from './portfolio.models';

/**
 * Contratos do rebalanceamento — conferidos no Swagger e contra a API real.
 *
 * A regra que atravessa tudo: **o motor nunca sugere venda**. Ele devolve
 * compras para o que está abaixo do alvo (`recommendations`) e, à parte,
 * sinaliza o que está muito acima (`alerts`) — que é informação, não ação.
 * Vender é evento tributável e a decisão é do investidor.
 */

/**
 * Meta de alocação. Exatamente um entre `assetId` e `assetClass`.
 *
 * Meta por ativo tem **precedência** sobre a da classe: o ativo com meta
 * própria sai do balde da classe, e a meta da classe passa a valer só para os
 * demais ativos dela.
 */
export interface AllocationTarget {
  id: string;
  assetId: string | null;
  assetClass: AssetClass | null;
  targetPercentage: string;
}

export interface CreateAllocationTargetPayload {
  assetId?: string;
  assetClass?: AssetClass;
  targetPercentage: string;
}

/** Uma compra sugerida. Nunca uma venda. */
export interface RebalanceRecommendation {
  assetClass: AssetClass;
  assetId: string | null;
  assetTicker: string | null;
  targetPercentage: string;
  currentValue: string;
  targetValue: string;
  gap: string;
  suggestedAmount: string;
  /**
   * Texto pronto da API para o caso em que não há ativo a apontar — renda
   * fixa, onde aportar significa abrir nova aplicação. Exibido como veio.
   */
  note: string | null;
}

/**
 * Concentração acima do alvo. **Não é ação pendente**: existe para o usuário
 * saber, e se corrige aportando nas outras metas.
 */
export interface ConcentrationAlert {
  assetClass: AssetClass;
  assetId: string | null;
  assetTicker: string | null;
  targetPercentage: string;
  currentValue: string;
  targetValue: string;
  /** Quanto o valor atual excede o alvo, em %. */
  excessPercentage: string;
}

export interface RebalanceSimulation {
  currentTotalPatrimony: string;
  contributionAmount: string;
  newTotalPatrimony: string;
  totalAllocatedTargetPercentage: string;
  /** Parte do aporte fora do alcance das metas — não some, só não é alocada. */
  unallocatedAmount: string;
  recommendations: RebalanceRecommendation[];
  alerts: ConcentrationAlert[];
}

export interface SimulateRebalancePayload {
  contributionAmount: string;
  concentrationThresholdPercentage?: string;
}
