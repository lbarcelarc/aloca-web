import { AssetClass } from './portfolio.models';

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

export interface CompositionEntry {
  assetClass: AssetClass;
  value: string;
  /** Percentual do patrimônio, já calculado pela API. */
  percentage: string;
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
  /** Base mista: posições a custo, renda fixa a valor de hoje. */
  totalPatrimony: string;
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
  generatedAt: string;
}
