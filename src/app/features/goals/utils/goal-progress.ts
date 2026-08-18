import { AssetClass } from '../../../core/models/portfolio.models';
import { Goal, GoalSource, GoalSourceType } from '../../../core/models/goal.models';

/**
 * Apresentação do progresso de uma meta.
 *
 * Nada aqui calcula valor: a API devolve `currentAmount`, `remainingAmount`,
 * `percentage`, `requiredMonthlyContribution` e `overdue` prontos. As funções
 * abaixo escolhem rótulo e desenham geometria.
 */

/**
 * Largura da barra, em porcentagem.
 *
 * Mesma justificativa registrada em `cash-flow/utils/budget-usage.ts` — barra
 * de progresso precisa de uma largura, e largura é geometria, não afirmação
 * financeira. Aqui o caso é **ainda mais fraco** que o do orçamento: lá o
 * front dividia gasto por limite para obter a razão; aqui a porcentagem já
 * vem pronta da API (`percentage`, limitada a 100), e este `Number()` só a
 * converte em `width`. Nenhuma razão é calculada, nenhum valor monetário é
 * derivado — e continua valendo que, no dia em que o resultado de uma conta
 * do front tiver unidade de dinheiro, ele passa a ser responsabilidade da API.
 */
export function barWidth(percentage: string | null | undefined): number {
  if (!percentage) return 0;
  const value = Number(percentage);
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

/** Percentual formatado: `"6.34"` → `6,34%`. */
export function formatPercentage(percentage: string | null | undefined): string {
  if (!percentage) return '—';
  const value = Number(percentage);
  if (!Number.isFinite(value)) return '—';
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(value)}%`;
}

const ASSET_CLASS_LABELS: Record<AssetClass, string> = {
  ACAO: 'Ações',
  BDR: 'BDRs',
  CRIPTO: 'Cripto',
  RENDA_FIXA: 'Renda fixa',
};

const SOURCE_TYPE_LABELS: Record<GoalSourceType, string> = {
  PATRIMONIO_TOTAL: 'Patrimônio total',
  CLASSE_ATIVO: 'Classe de ativo',
  CUSTODIANTE: 'Custodiante',
  CARTEIRA: 'Carteira',
  MANUAL: 'Valor manual',
};

/**
 * De onde o progresso é lido, em uma frase. Os nomes de carteira e
 * custodiante vêm resolvidos pela API na leitura — o front não cruza ids.
 */
export function sourceLabel(source: GoalSource): string {
  switch (source.type) {
    case 'PATRIMONIO_TOTAL':
      return 'Patrimônio total';
    case 'CARTEIRA':
      return `Carteira ${source.walletName ?? '—'}`;
    case 'CUSTODIANTE':
      return `Custodiante ${source.custodianName ?? '—'}`;
    case 'CLASSE_ATIVO':
      return source.assetClass ? ASSET_CLASS_LABELS[source.assetClass] : 'Classe de ativo';
    case 'MANUAL':
      return 'Valor informado manualmente';
  }
}

export function sourceTypeLabel(type: GoalSourceType): string {
  return SOURCE_TYPE_LABELS[type];
}

/** Data `YYYY-MM-DD` (ou ISO) em `dd/mm/aaaa`, sem reinterpretar fuso. */
export function goalDate(value: string | null): string {
  if (!value) return '—';
  const [year, month, day] = value.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

/**
 * O aporte mensal só faz sentido enquanto há prazo pela frente.
 *
 * Com o prazo vencido a API devolve `monthsRemaining: 0` e
 * `requiredMonthlyContribution` igual ao faltante inteiro — exibir isso como
 * "aporte por mês" seria mentira, então a tela mostra o prazo vencido no lugar.
 */
export function showsMonthlyContribution(goal: Goal): boolean {
  return (
    goal.status === 'EM_ANDAMENTO' &&
    !goal.progress.overdue &&
    goal.progress.requiredMonthlyContribution !== null &&
    (goal.progress.monthsRemaining ?? 0) > 0
  );
}
