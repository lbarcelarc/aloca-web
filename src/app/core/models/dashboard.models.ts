import { AssetClass } from './portfolio.models';

/**
 * Resumo do `GET /ai-insights/summary`.
 *
 * É o único endpoint que devolve patrimônio **agregado** e composição por
 * classe — daí o dashboard depender dele para o bloco principal, e não só
 * para o texto. Consequência assumida: os números do topo chegam junto com a
 * chamada ao LLM (0,8–1,5 s medidos), em vez dos ~200 ms dos demais blocos.
 *
 * `insight` é opcional de propósito: quando o LLM falha, a API responde os
 * números sem o texto, e a tela precisa continuar de pé.
 */

export interface CompositionEntry {
  assetClass: AssetClass;
  value: string;
  /** Percentual do patrimônio, já calculado pela API. */
  percentage: string;
}

/** Alerta de concentração, na forma resumida que este endpoint devolve. */
export interface SummaryAlert {
  assetClass: AssetClass;
  assetTicker: string | null;
  excessPercentage: string;
}

/**
 * Apuração do mês **anterior** — que é justamente o DARF que vence agora,
 * já que o imposto é pago no mês seguinte ao da apuração.
 */
export interface SummaryTax {
  referenceMonth: string;
  totalTaxDueViaDarf: string;
  totalIrWithheldAtSource: string;
  darfDueDate: string;
}

export interface InsightsSummaryData {
  /** Base mista: posições a custo, renda fixa a valor de hoje. */
  totalPatrimony: string;
  compositionByClass: CompositionEntry[];
  rebalance: {
    hasTargets: boolean;
    recommendations: unknown[];
    alerts: SummaryAlert[];
  };
  taxLastMonth: SummaryTax;
}

export interface InsightsSummary {
  data: InsightsSummaryData;
  /** Texto do LLM. Ausente quando a geração falha. */
  insight?: string | null;
  generatedAt?: string;
}
