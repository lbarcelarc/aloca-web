/**
 * Contratos do relatório fiscal — conferidos no Swagger e contra a API real.
 *
 * A regra que organiza tudo aqui: imposto **devido** (ações e cripto, a pagar
 * via DARF) e imposto **retido na fonte** (renda fixa, já descontado) são
 * naturezas diferentes e a API os mantém em campos separados. Nada nos tipos
 * abaixo os junta, e a tela também não.
 */

export type TaxAssetClass = 'ACOES' | 'CRYPTO';
export type TaxModality = 'SWING' | 'DAY';

/**
 * Uma linha de apuração: uma classe numa modalidade, num mês.
 *
 * `isExempt` é o veredito da API sobre a isenção mensal — o front nunca
 * compara `totalSold` com limite nenhum (ver `utils/tax-notes.ts`).
 */
export interface TaxAssessment {
  totalSold: string;
  /** Lucro (positivo) ou prejuízo (negativo) bruto do mês. */
  grossResult: string;
  isExempt: boolean;
  /** Prejuízo de meses anteriores usado para abater o lucro deste mês. */
  lossCarriedForward: string;
  taxableGain: string;
  taxDue: string;
  /** Prejuízo que sobra para compensar em meses seguintes. */
  lossCarriedToNextMonth: string;
}

/** Um resgate de renda fixa ocorrido no mês. O IR aqui já foi retido. */
export interface FixedIncomeRedemptionEntry {
  applicationId: string;
  paperType: string;
  custodianId: string;
  principal: string;
  applicationDate: string;
  redemptionDate: string;
  grossYield: string;
  /** IOF **não é imposto de renda** e não entra em nenhum total de IR. */
  iofWithheld: string;
  irWithheld: string;
  netRedemptionValue: string;
}

export interface MonthlyTaxReport {
  year: number;
  month: number;
  referenceMonth: string;
  /** `null` em cada modalidade sem movimento no mês. */
  stocks: { swing: TaxAssessment | null; day: TaxAssessment | null };
  /** Cripto não tem modalidade: day trade não é distinguido nesta classe. */
  crypto: TaxAssessment | null;
  fixedIncome: { redemptions: FixedIncomeRedemptionEntry[] };
  /** A pagar pelo usuário. */
  totalTaxDueViaDarf: string;
  /** Já descontado na fonte — nada a pagar. */
  totalIrWithheldAtSource: string;
  totalIofWithheld: string;
  darfDueDate: string;
}

/** Totais anuais de uma classe/modalidade. */
export interface AnnualClassSummary {
  totalSold: string;
  totalGrossResult: string;
  totalTaxDue: string;
  /** Prejuízo que atravessa o ano e segue compensável no ano seguinte. */
  lossCarriedRemainingEndOfYear: string;
}

export interface AnnualFixedIncomeSummary {
  redemptionCount: number;
  totalPrincipalRedeemed: string;
  totalGrossYield: string;
  totalIofWithheld: string;
  totalIrWithheld: string;
  totalNetReceived: string;
}

export interface AnnualTaxReport {
  year: number;
  stocks: { swing: AnnualClassSummary; day: AnnualClassSummary };
  crypto: AnnualClassSummary;
  fixedIncome: AnnualFixedIncomeSummary;
  totalTaxDueViaDarf: string;
  totalIrWithheldAtSource: string;
  /** Os 12 meses, inclusive os sem movimento. */
  months: MonthlyTaxReport[];
}
