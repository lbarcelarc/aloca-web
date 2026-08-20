/**
 * Contratos da projeção patrimonial — conferidos no Swagger e contra a API.
 *
 * A taxa de retorno é **input do usuário**: a API não busca histórico nem
 * estima nada. A tela mostra a premissa junto do resultado, em vez de deixá-la
 * implícita atrás de um gráfico.
 */

/** Um mês da projeção por juros compostos. */
export interface ProjectionPoint {
  month: number;
  totalPatrimony: string;
  contributedAccumulated: string;
  yieldAccumulated: string;
}

export interface CompoundProjection {
  initialPatrimony: string;
  monthlyContribution: string;
  annualReturnRate: string;
  /** Taxa mensal equivalente, com 6 casas: `"0.006434"`. */
  effectiveMonthlyRate: string;
  months: number;
  /** Começa no mês 1. */
  series: ProjectionPoint[];
  finalTotalPatrimony: string;
  finalContributedAccumulated: string;
  finalYieldAccumulated: string;
}
