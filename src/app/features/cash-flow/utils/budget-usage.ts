/**
 * Consumo do orçamento: a **única** derivação numérica do front neste projeto.
 *
 * Por que é aceitável aqui
 * ------------------------
 * A barra de progresso é um elemento visual — precisa de uma largura em
 * porcentagem, e não existe largura sem uma razão entre gasto e limite. O
 * número que sai daqui governa um `width` de CSS e um rótulo discreto ao lado
 * da barra; ele não é dinheiro, não é somado a nada, não é enviado à API e não
 * é a informação principal da tela. Os valores financeiros de verdade
 * ("R$ 333,33 de R$ 500,00") continuam vindo prontos da API, exibidos como
 * string e com proeminência maior que a porcentagem.
 *
 * Por que isso não abre precedente
 * --------------------------------
 * A regra do projeto é que a API é a dona de todo cálculo financeiro — preço
 * médio, IR, rebalanceamento, projeção, e também qualquer soma, saldo ou
 * diferença de valores. O que autoriza a conta abaixo é justamente ela **não
 * produzir uma afirmação financeira**: o resultado é adimensional e serve de
 * geometria. No instante em que o resultado de um cálculo do front voltar a
 * ter unidade de dinheiro — "faltam R$ 166,67 para o limite", um total do mês,
 * um saldo entre receitas e despesas — ele deixa de caber aqui e passa a ser
 * responsabilidade da API, mesmo que a conta pareça trivial. Se um dia essa
 * distinção ficar difícil de sustentar numa tela nova, o caminho é pedir o
 * campo pronto ao backend, não estender este arquivo.
 *
 * O `Number()` abaixo é o único do módulo e está confinado a estas funções.
 */

/** Faixa de consumo, para a cor da barra. */
export type BudgetUsageLevel = 'ok' | 'near' | 'over';

/** A partir de quanto o consumo já merece atenção. */
const NEAR_THRESHOLD = 0.8;

/**
 * Razão gasto/limite, sem teto — passar de 1 é informação, não erro.
 * Devolve `null` quando não dá para dividir (limite ausente, zerado ou
 * ilegível), e aí a UI mostra a barra vazia em vez de inventar um número.
 */
export function usageRatio(
  spent: string | null | undefined,
  limit: string | null | undefined,
): number | null {
  if (!spent || !limit) return null;
  const spentValue = Number(spent);
  const limitValue = Number(limit);
  if (!Number.isFinite(spentValue) || !Number.isFinite(limitValue) || limitValue <= 0) return null;
  return spentValue / limitValue;
}

/** Largura da barra, em porcentagem, limitada a 100 para não vazar do trilho. */
export function usageBarWidth(ratio: number | null): number {
  if (ratio === null) return 0;
  return Math.min(100, Math.max(0, Math.round(ratio * 100)));
}

/** Rótulo da barra. Sem teto: estourar o orçamento precisa aparecer. */
export function usageLabel(ratio: number | null): string {
  if (ratio === null) return '—';
  return `${Math.round(ratio * 100)}%`;
}

export function usageLevel(ratio: number | null): BudgetUsageLevel {
  if (ratio === null) return 'ok';
  if (ratio > 1) return 'over';
  return ratio >= NEAR_THRESHOLD ? 'near' : 'ok';
}
