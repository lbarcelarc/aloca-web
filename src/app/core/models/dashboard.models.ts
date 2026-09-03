import { AssetClass } from './portfolio.models';
import { LatestMarketGain, PatrimonyBasis } from './patrimony.models';

/**
 * Resposta do `GET /dashboard/summary` — a fonte única dos números da tela
 * Início.
 *
 * Nasceu como o campo `data` do `GET /ai-insights/summary` e foi extraída na
 * API para um módulo próprio, de propósito: os números da primeira tela não
 * podem depender do módulo de LLM, que será removido. Aqui não há chamada de
 * modelo, não há token gasto e a resposta volta em ~200 ms.
 *
 * O formato é PLANO. O invólucro `data` da resposta antiga existia só para
 * separar os números do irmão `insight`; sem o irmão, manter o invólucro
 * seria herdar um formato cuja causa deixou de existir.
 *
 * NÃO TEM alerta de concentração, e a ausência é deliberada — ver
 * `attention-block.component.ts`.
 */

/**
 * QUATRO valores, não dois — e tratar como booleano ("tem cotação ou não")
 * perde justamente o caso que a classe existe para expressar.
 *
 * - `MARKET`: todos os papéis da classe têm cotação.
 * - `COST`: nenhum tem; vale o custo de aquisição.
 * - `MODEL`: renda fixa, sempre — juros compostos até hoje, não cotação.
 * - `MISTA`: a classe tem papel cotado E papel sem cotação. É o valor que
 *   um rótulo binário não consegue dizer.
 */
export type ClassValuation = 'MARKET' | 'COST' | 'MODEL' | 'MISTA';

export interface CompositionEntry {
  assetClass: AssetClass;
  value: string;
  /** Percentual do patrimônio, já calculado pela API. */
  percentage: string;
  valuation: ClassValuation;
}

/**
 * DE QUE o `totalPatrimony` é feito.
 *
 * O total é SEMPRE uma mistura — ações a preço, ações sem cotação a custo,
 * renda fixa a modelo — e continuará sendo: renda fixa não tem preço de
 * mercado. O que não pode é a mistura ser silenciosa, e é isso que este
 * bloco resolve.
 *
 * `answers` e `doesNotAnswer` vêm prontos da API e são RENDERIZADOS como
 * vieram, mesma regra do rótulo da série de patrimônio: a frase muda
 * conforme haja ou não linha a custo, e reescrevê-la aqui a congelaria num
 * dos dois casos.
 */
export interface PatrimonyComposition {
  /** Quantas posições entraram com preço do provedor. */
  pricedPositions: number;
  /** Quantas entraram a custo por falta de cotação. */
  positionsAtCost: number;
  /** Renda fixa é sempre a modelo; o campo existe para não parecer omissão. */
  fixedIncome: 'MODEL';
  /**
   * A cotação **mais VELHA** usada, que é a que define a idade do total.
   *
   * A mais nova diria que o número é fresco quando metade dele não é — por
   * isso a API manda esta, e a tela exibe esta.
   */
  oldestPriceAsOf: string | null;
  answers: string;
  doesNotAnswer: string;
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

export interface DashboardSummary {
  /**
   * Mistura declarada: ver `patrimonyComposition`, que diz quantas posições
   * entraram a preço e quantas a custo.
   */
  totalPatrimony: string;
  /** `MARKET` desde que existe cotação. O carimbo da tela sai DAQUI. */
  patrimonyBasis: PatrimonyBasis;
  patrimonyComposition: PatrimonyComposition;
  compositionByClass: CompositionEntry[];
  /**
   * `null` quando a apuração fiscal do mês anterior falha na API. A tela
   * continua de pé sem ele: patrimônio e composição não dependem do fiscal,
   * e o item de DARF simplesmente não aparece.
   */
  taxLastMonth: SummaryTax | null;
  /**
   * ADITIVO e `null` na maioria dos casos — só existe quando há aplicação de
   * renda fixa indexada ao CDI que NÃO pôde ser apurada até hoje (a taxa da
   * ponta ainda não foi publicada, ou o Banco Central não respondeu).
   *
   * Quando vem, o `totalPatrimony` continua sendo um número real: é o apurado
   * até onde a série alcança, nunca zero e nunca estimado. Este campo é o que
   * impede que ele seja lido como definitivo, e é renderizado como veio — a
   * frase da API nomeia a data até onde foi.
   */
  fixedIncomeCoverageWarning: string | null;
  /**
   * O ganho do último mês da série a mercado, ou `null` quando não existe
   * série nenhuma — estado de quem ainda não reconstruiu o histórico.
   *
   * ⚠️ **NÃO derivar isto da série no front.** O mesmo número aparece no
   * gráfico de patrimônio; puxá-lo do último ponto por conta própria criaria
   * uma segunda fonte de verdade, e a regra de "qual é o último" passaria a
   * existir em dois lugares.
   *
   * ⚠️ **`gain.value` nulo COM o bloco presente é RECUSA, não vazio.** As
   * quatro razões: a composição mudou entre os pontos, o contador de posições
   * sem cotação saiu do zero, um mês é captura contra reconstrução, e o mês
   * anterior falta. Sem elas o número seria valorização FABRICADA pela
   * chegada da cotação — e a tela deve mostrar `refusedBecause`, nunca um
   * traço mudo.
   */
  monthlyGain: LatestMarketGain | null;
  generatedAt: string;
}
