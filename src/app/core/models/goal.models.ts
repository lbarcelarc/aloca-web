import { AssetClass } from './portfolio.models';

/**
 * Contratos de metas financeiras — conferidos no Swagger e contra a API real.
 *
 * O progresso **não** é lançado à mão: a meta aponta para uma fonte e o valor
 * acumulado é lido do patrimônio real a cada consulta. Tudo que a tela precisa
 * mostrar vem calculado da API — o front não deriva nenhum valor monetário.
 */

export type GoalSourceType =
  'PATRIMONIO_TOTAL' | 'CLASSE_ATIVO' | 'CUSTODIANTE' | 'CARTEIRA' | 'MANUAL';

export type GoalStatus = 'EM_ANDAMENTO' | 'ATINGIDA' | 'CANCELADA';

/**
 * De onde o progresso é lido. Os nomes de carteira e custodiante vêm
 * resolvidos na leitura (`GET`), então a tela não precisa cruzar ids.
 *
 * A fonte é **imutável** depois da criação: `PATCH /goals/{id}` recusa
 * qualquer campo de fonte com "property sourceType should not exist".
 */
export interface GoalSource {
  type: GoalSourceType;
  assetClass: AssetClass | null;
  custodianId: string | null;
  custodianName: string | null;
  walletId: string | null;
  walletName: string | null;
}

/**
 * Progresso calculado pela API em tempo real.
 *
 * Em meta ATINGIDA, `currentAmount` é o **snapshot congelado** do momento do
 * atingimento: se o patrimônio cair depois, a meta continua atingida com o
 * valor daquele momento — verificado contra a produção.
 */
export interface GoalProgress {
  currentAmount: string;
  /** Nunca negativo. */
  remainingAmount: string;
  /** Limitado a 100.00. */
  percentage: string;
  /** Meses cheios até a data-alvo; `null` sem prazo ou atingida, `0` se venceu. */
  monthsRemaining: number | null;
  /**
   * Faltante dividido pelos meses restantes, **sem considerar rendimento**
   * (decisão da API, para não produzir falsa precisão). `null` sem prazo ou
   * em meta atingida.
   */
  requiredMonthlyContribution: string | null;
  /** Data-alvo passou e a meta não foi atingida. */
  overdue: boolean;
}

export interface Goal {
  id: string;
  name: string;
  targetAmount: string;
  targetDate: string | null;
  source: GoalSource;
  status: GoalStatus;
  achievedAt: string | null;
  progress: GoalProgress;
}

/**
 * Campos de fonte são exclusivos entre si: a API recusa com 400 tanto a falta
 * do campo exigido pelo tipo quanto a presença do campo de outro tipo
 * ("sourceWalletId não se aplica a sourceType = PATRIMONIO_TOTAL").
 */
export interface CreateGoalPayload {
  name: string;
  targetAmount: string;
  targetDate?: string;
  sourceType: GoalSourceType;
  sourceAssetClass?: AssetClass;
  sourceCustodianId?: string;
  sourceWalletId?: string;
  manualAmount?: string;
}

/** O que a API aceita alterar. A fonte fica de fora, de propósito. */
export interface UpdateGoalPayload {
  name?: string;
  targetAmount?: string;
  /** `null` remove o prazo da meta. */
  targetDate?: string | null;
  /** Só aceito quando a meta é MANUAL. */
  manualAmount?: string;
}
