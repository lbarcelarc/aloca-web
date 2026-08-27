import { AssetClass } from './portfolio.models';

/**
 * Contratos da série de patrimônio — conferidos no código da API e contra a
 * produção, porque o Swagger está fechado lá.
 */

/**
 * A BASE do número, e ela viaja com o dado de propósito.
 *
 * `COST` é patrimônio a custo de aquisição, reconstruível do ledger inteiro.
 * `MARKET` passou a existir com a cotação de ação, e é CAPTURÁVEL apenas: só
 * o mês recém-fechado, imutável depois de gravado, e sem backfill.
 *
 * **As duas convivem como SÉRIES SEPARADAS, nunca como uma linha que muda de
 * base no meio.** É exatamente para isso que este campo existe: sem ele, o
 * gráfico emendaria "quanto eu aportei" com "quanto vale" e o degrau entre os
 * dois pareceria rendimento.
 */
export type PatrimonyBasis = 'COST' | 'MARKET';

export interface SnapshotClassValue {
  assetClass: AssetClass;
  value: string;
}

/**
 * Um mês da série.
 *
 * `answers` e `doesNotAnswer` vêm da API, e a tela EXIBE as duas: o rótulo do
 * gráfico é dado, não decoração de documentação. Patrimônio a custo responde
 * "quanto eu aportei ao longo do tempo" e não responde "quanto rendeu" —
 * quem lê o gráfico sem essa frase conclui a segunda coisa.
 */
export interface PatrimonySnapshot {
  referenceMonth: string;
  basis: PatrimonyBasis;
  answers: string;
  doesNotAnswer: string;
  cutoffDate: string;
  total: string;
  /** As quatro classes vêm sempre, zeros inclusive — classe zerada é linha com 0. */
  byClass: SnapshotClassValue[];
  capturedAt: string;
}

/**
 * Resultado de capturar um mês.
 *
 * `staleMonthsWarning` aparece quando o recálculo deixou meses POSTERIORES
 * obsoletos: uma operação retroativa entra na base de custo de todos os meses
 * seguintes, não só do dela. Sem mostrar isso, o gráfico desenha pontos que
 * mentem — e a saída é o backfill.
 */
export interface CaptureSnapshotResult {
  snapshot: PatrimonySnapshot;
  changed?: boolean;
  staleMonthsWarning?: string;
}

export interface BackfillResult {
  monthsCaptured: number;
  monthsRecalculated: number;
  from: string | null;
  to: string | null;
  snapshots: PatrimonySnapshot[];
}
