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

/**
 * COMO a linha foi valorizada. `MISTA` é o caso comum, não a borda: basta um
 * papel sem cotação na classe.
 */
export type SnapshotValuation = 'MARKET' | 'COST' | 'MODEL' | 'MISTA';

export interface SnapshotClassValue {
  assetClass: AssetClass;
  value: string;
  valuation: SnapshotValuation;
  pricedPositions: number;
  positionsAtCost: number;
}

/**
 * DE QUE O TOTAL DO MÊS É FEITO.
 *
 * O total a mercado NUNCA é só "a mercado": renda fixa entra a modelo e ação
 * sem cotação entra a custo. Sem isto, um ponto com metade das posições a
 * custo é indistinguível de um inteiramente cotado — mesmo número, nada
 * acompanhando.
 *
 * `priceAsOf` NÃO é a data de corte: capturar julho em 14 de setembro aplica
 * o preço de 14/09 à quantidade de 31/07. Nulo em COST, e nas linhas gravadas
 * antes deste campo existir na API.
 */
export interface SnapshotComposition {
  valuation: SnapshotValuation;
  pricedPositions: number;
  positionsAtCost: number;
  priceAsOf: string | null;
}

/**
 * Um mês da série.
 *
 * `answers` e `doesNotAnswer` vêm da API, e a tela EXIBE as duas: o rótulo do
 * gráfico é dado, não decoração de documentação. Patrimônio a custo responde
 * "quanto eu aportei ao longo do tempo" e não responde "quanto rendeu" —
 * quem lê o gráfico sem essa frase conclui a segunda coisa.
 *
 * ---
 * `answers` É DA SÉRIE; `doesNotAnswer` É DO PONTO
 *
 * A distinção passou a existir quando a API derivou o segundo do conteúdo de
 * cada mês. `answers` é o rótulo da BASE e é igual em todos os pontos de uma
 * série. `doesNotAnswer` varia: um mês inteiramente cotado e um com metade
 * das posições a custo dizem coisas diferentes.
 *
 * Consequência para a tela, e é o defeito que isto corrigiu: exibir o
 * `doesNotAnswer` do PRIMEIRO ponto como legenda do gráfico inteiro declarava
 * sobre sete meses uma frase que só valia para um.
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
  /** De que o total DESTE mês é feito. Ver `SnapshotComposition`. */
  composition: SnapshotComposition;
  capturedAt: string;
}

/**
 * Resultado de remover o ponto de um mês.
 *
 * A rota existe porque um ponto MARKET gravado errado era PERMANENTE: a série
 * a mercado é imutável para não trocar histórico pela foto de hoje, e sem
 * remoção o número errado ficava para sempre. Ponto errado é pior que ponto
 * nenhum — série mais curta é honesta.
 *
 * `removed` vem no corpo, e não é redundância: para MARKET esta resposta é o
 * ÚNICO registro que resta do número apagado.
 */
export interface RemoveSnapshotResult {
  removed: PatrimonySnapshot;
  rowsRemoved: number;
  recapturable: boolean;
  consequence: string;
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
