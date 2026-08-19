/**
 * Contratos da projeção patrimonial — conferidos no Swagger e contra a API.
 *
 * Retorno esperado e volatilidade são **inputs do usuário**: a API não busca
 * histórico nem estima nada. É por isso que o Monte Carlo devolve um bloco
 * `assumptions` — as premissas acompanham o resultado em vez de ficarem
 * implícitas, e a tela é obrigada a mostrá-las.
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

/** Um mês do funil de cenários. */
export interface MonteCarloPoint {
  month: number;
  p10: string;
  p50: string;
  p90: string;
}

/**
 * Premissas da rodada. `seed` identifica **aquele sorteio**: a API gera uma
 * nova a cada requisição e não aceita seed como entrada, então rodar de novo
 * com os mesmos números produz um resultado ligeiramente diferente
 * (verificado: p50 final de 114.850,49 e depois 113.529,24).
 */
export interface MonteCarloAssumptions {
  distribution: string;
  monthlyMeanLogReturn: string;
  monthlyVolatility: string;
  scenarios: number;
  seed: number;
  /** Texto explicativo da própria API — exibido literalmente. */
  note: string;
}

export interface MonteCarloProjection {
  initialPatrimony: string;
  monthlyContribution: string;
  expectedReturnRate: string;
  volatility: string;
  assumptions: MonteCarloAssumptions;
  months: number;
  /** Começa no mês 0, com o patrimônio atual. */
  series: MonteCarloPoint[];
  final: { p10: string; p50: string; p90: string };
}
