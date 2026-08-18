import { TaxAssessment } from '../../../core/models/tax.models';

/**
 * Frases que explicam a apuração de um mês.
 *
 * Nada aqui calcula imposto: as funções recebem o veredito que a API já deu
 * (`isExempt`, `taxDue`, `lossCarriedToNextMonth`) e escolhem o texto.
 *
 * ⚠️ ATENÇÃO — VALORES DE LEI ESCRITOS À MÃO
 * ------------------------------------------
 * Os limites de isenção abaixo (R$ 20 mil/mês em ações e BDR, R$ 35 mil/mês em
 * cripto) são **texto de referência**, não parâmetros do cálculo. Quem decide
 * se o mês é isento é a API, através do booleano `isExempt`; o front nunca
 * compara `totalSold` com esses números e nunca os usa em conta nenhuma — eles
 * existem só para a frase explicar ao usuário POR QUE não há imposto.
 *
 * A consequência é que eles podem ficar defasados em silêncio: se a Receita
 * mudar o limite, ou se a API passar a apurar por outro valor, a tela vai
 * continuar dizendo "R$ 20 mil" e ninguém vai perceber pelo teste — o
 * `isExempt` continuará correto, só a explicação estará errada. **Se você
 * mexer na regra de isenção do `aloca-api`, atualize estas constantes junto.**
 * O ideal seria a API devolver o limite aplicado no próprio relatório, e aí
 * estas constantes saem daqui.
 *
 * Última conferência contra a regra da API: 18/08/2026.
 */
const EXEMPTION_LIMIT_LABEL = {
  ACOES: 'R$ 20 mil',
  CRYPTO: 'R$ 35 mil',
} as const;

export type ExemptionScope = keyof typeof EXEMPTION_LIMIT_LABEL;

/** Há retenção/imposto de fato? Teste textual, sem converter dinheiro. */
export function hasValue(value: string | null | undefined): boolean {
  return !!value && /[1-9]/.test(value);
}

/** Resultado negativo — prejuízo no mês. */
export function isLoss(grossResult: string): boolean {
  return grossResult.trim().startsWith('-');
}

/**
 * Por que o mês não gerou imposto, quando a API o marcou como isento.
 * O valor vendido vem da própria resposta; o limite é o texto de referência
 * documentado acima.
 */
export function exemptionNote(assessment: TaxAssessment, scope: ExemptionScope): string {
  if (!assessment.isExempt) return '';
  const classe = scope === 'ACOES' ? 'ações e BDR' : 'cripto';
  return (
    `Mês isento: as vendas de ${classe} ficaram abaixo do limite mensal de ` +
    `isenção (${EXEMPTION_LIMIT_LABEL[scope]}), então não há imposto a pagar ` +
    'mesmo com lucro no período.'
  );
}

/** O que acontece com o prejuízo do mês. */
export function lossNote(assessment: TaxAssessment): string {
  if (!hasValue(assessment.lossCarriedToNextMonth)) return '';
  return (
    'O prejuízo fica acumulado e abate lucros futuros da mesma modalidade — ' +
    'não vence e não se perde no fim do ano.'
  );
}

/** Quando parte do lucro do mês foi abatida por prejuízo anterior. */
export function carriedForwardNote(assessment: TaxAssessment): string {
  if (!hasValue(assessment.lossCarriedForward)) return '';
  return 'Já descontado o prejuízo acumulado de meses anteriores.';
}
