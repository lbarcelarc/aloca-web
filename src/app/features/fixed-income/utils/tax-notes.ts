import {
  FixedIncomeApplication,
  PaperType,
  rateModeOf,
} from '../../../core/models/fixed-income.models';

/**
 * Textos que explicam a mordida de imposto na simulação de resgate.
 *
 * Nada aqui calcula: as funções recebem o que a API já devolveu (alíquota,
 * valor retido, dias decorridos) e escolhem a frase correspondente. A tabela de
 * faixas do IR abaixo é **legenda**, indexada pela alíquota que a própria API
 * mandou — não é uma conta de prazo que o front refaça.
 */

/** LCI e LCA são isentas de IR e de IOF para pessoa física. */
export function isExempt(paperType: PaperType): boolean {
  return paperType === 'LCI' || paperType === 'LCA';
}

/**
 * Há retenção de fato? Teste textual sobre a string da API — `"0.00"` não tem
 * nenhum dígito diferente de zero. Evita converter dinheiro para `number` só
 * para comparar com zero.
 */
export function hasCharge(value: string | null | undefined): boolean {
  return !!value && /[1-9]/.test(value);
}

/** Faixa da tabela regressiva do IR, a partir da alíquota devolvida pela API. */
const IR_BRACKETS: ReadonlyArray<{ rate: number; label: string }> = [
  { rate: 22.5, label: 'resgate em até 180 dias' },
  { rate: 20, label: 'resgate de 181 a 360 dias' },
  { rate: 17.5, label: 'resgate de 361 a 720 dias' },
  { rate: 15, label: 'resgate acima de 720 dias' },
];

/**
 * Legenda da faixa. Devolve string vazia para alíquota fora da tabela — melhor
 * não legendar do que legendar errado se a API mudar as faixas.
 */
export function irBracketLabel(irRate: string): string {
  const rate = Number(irRate);
  if (!Number.isFinite(rate)) return '';
  return IR_BRACKETS.find((bracket) => bracket.rate === rate)?.label ?? '';
}

/** Percentual formatado para exibição: `"22.50"` → `22,5%`. */
export function formatRate(rate: string | null | undefined): string {
  if (rate === null || rate === undefined || rate === '') return '—';
  const value = Number(rate);
  if (!Number.isFinite(value)) return rate;
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 }).format(value)}%`;
}

/**
 * COMO A TAXA DESTE PAPEL SE ESCREVE — e é aqui que a confusão que motivou a
 * feature é impedida na leitura.
 *
 * Papel INDEXED se escreve `115% do CDI`, NUNCA como percentual ao ano: a
 * taxa efetiva de um indexado só existe em relação a um período, e `115%`
 * seguido de "a.a." seria um rendimento de 115% ao ano — a mesma leitura
 * errada que fazia alguém digitar 115 num campo de taxa efetiva.
 *
 * Papel RESOLVED se escreve `13,65% a.a.`, com o "a.a." presente: sem ele os
 * dois números voltam a ser indistinguíveis na tela.
 *
 * `contractedRate` nulo não é dado faltando quando o modo é INDEXED, e por
 * isso o modo é consultado ANTES do valor — inverter a ordem devolveria "—"
 * para toda aplicação indexada.
 */
export function rateLabel(
  application: Pick<
    FixedIncomeApplication,
    'rateMode' | 'contractedRate' | 'indexPercentage' | 'indexType'
  >,
): string {
  if (rateModeOf(application) === 'INDEXED') {
    const percentage = formatRate(application.indexPercentage);
    return percentage === '—' ? '—' : `${percentage} do ${application.indexType}`;
  }

  const rate = formatRate(application.contractedRate);
  return rate === '—' ? '—' : `${rate} a.a.`;
}

/**
 * Por que o IOF está (ou não está) incidindo.
 *
 * Regra da API: IOF regressivo sobre o rendimento, só em CDB e só quando o
 * resgate acontece dentro dos 30 primeiros dias.
 */
export function iofNote(paperType: PaperType, daysElapsed: number, iofWithheld: string): string {
  if (isExempt(paperType)) return '';

  if (hasCharge(iofWithheld)) {
    return (
      `Incide porque o resgate acontece ${daysElapsed} ` +
      `${daysElapsed === 1 ? 'dia' : 'dias'} após a aplicação. Em CDB o IOF é regressivo sobre ` +
      'o rendimento e zera a partir do 30º dia.'
    );
  }

  return 'Resgate após o 30º dia: o IOF não incide.';
}

/** Por que o IR é o que é — inclusive a base já descontada do IOF. */
export function irNote(paperType: PaperType, irRate: string, iofWithheld: string): string {
  if (isExempt(paperType)) return '';

  const bracket = irBracketLabel(irRate);
  const base = hasCharge(iofWithheld)
    ? ' O IR incide sobre o rendimento já descontado do IOF, não sobre o rendimento cheio.'
    : '';

  return bracket ? `Tabela regressiva: ${bracket}.${base}` : base.trim();
}

/** Aviso de isenção, no lugar de um "R$ 0,00" sem explicação. */
export function exemptionNote(paperType: PaperType): string {
  return isExempt(paperType)
    ? `${paperType} é isenta de IR e de IOF para pessoa física: o valor líquido é igual ao bruto.`
    : '';
}
