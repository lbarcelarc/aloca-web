import { PatrimonyComposition } from './dashboard.models';
import { PatrimonyBasis } from './patrimony.models';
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
  /**
   * ADITIVOS: de que é feito o PONTO DE PARTIDA da projeção.
   *
   * Projetar juros compostos sobre um número cuja natureza a tela não sabe
   * declarar dá precisão a uma premissa desconhecida — o mesmo defeito que
   * a taxa de retorno visível ao lado da curva existe para evitar.
   */
  initialPatrimonyBasis: PatrimonyBasis;
  initialPatrimonyComposition: PatrimonyComposition;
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
