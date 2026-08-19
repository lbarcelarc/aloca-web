import { Asset, AssetClass } from '../../../core/models/portfolio.models';
import { AllocationTarget } from '../../../core/models/rebalance.models';

/**
 * Organização das metas de alocação para exibição.
 *
 * A regra que estrutura tudo: **meta por ativo tem precedência sobre meta por
 * classe**. Um ativo com meta própria sai do balde da classe, e a meta da
 * classe passa a valer só para os demais ativos dela. Isso não é óbvio na
 * lista crua que a API devolve — ela é plana —, então a tela aninha as metas
 * de ativo sob a classe correspondente e diz o que ficou de fora.
 *
 * Verificado na produção: com PETR4 (meta própria) e VALE3 numa carteira, a
 * simulação devolveu a classe ACAO com `currentValue` igual só ao valor da
 * VALE3, e a recomendação da classe apontou VALE3 — não PETR4.
 */

export const ASSET_CLASS_LABELS: Record<AssetClass, string> = {
  ACAO: 'Ações',
  BDR: 'BDRs',
  CRIPTO: 'Cripto',
  RENDA_FIXA: 'Renda fixa',
};

/** Meta por ativo, já com o ativo resolvido. */
export interface AssetTargetView {
  target: AllocationTarget;
  asset: Asset | undefined;
}

/** Uma classe e as metas por ativo que foram recortadas dela. */
export interface ClassGroup {
  assetClass: AssetClass;
  label: string;
  /** Meta da classe, quando existe. Pode haver meta de ativo sem meta de classe. */
  classTarget: AllocationTarget | null;
  assetTargets: AssetTargetView[];
}

/**
 * Agrupa as metas por classe, aninhando as de ativo sob a classe do ativo.
 *
 * Meta de ativo cujo ativo não foi encontrado no cadastro ainda aparece — num
 * grupo próprio pela classe que o ativo declararia — em vez de sumir: meta
 * invisível seria pior que meta sem nome.
 */
export function groupByClass(
  targets: readonly AllocationTarget[],
  assets: readonly Asset[],
): ClassGroup[] {
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  const groups = new Map<AssetClass, ClassGroup>();

  const ensure = (assetClass: AssetClass): ClassGroup => {
    const existing = groups.get(assetClass);
    if (existing) return existing;
    const created: ClassGroup = {
      assetClass,
      label: ASSET_CLASS_LABELS[assetClass],
      classTarget: null,
      assetTargets: [],
    };
    groups.set(assetClass, created);
    return created;
  };

  for (const target of targets) {
    if (target.assetClass) {
      ensure(target.assetClass).classTarget = target;
      continue;
    }
    const asset = target.assetId ? byId.get(target.assetId) : undefined;
    // Sem o ativo em mãos não dá para saber a classe: cai em ACAO só para ter
    // onde aparecer, e a tela mostra o id no lugar do ticker.
    ensure(asset?.class ?? 'ACAO').assetTargets.push({ target, asset });
  }

  return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
}

/**
 * Soma dos percentuais-alvo, para a tela dizer quanto ainda cabe.
 *
 * Isto **não é valor monetário**: é percentual, e o número serve de dica de
 * preenchimento, não de afirmação financeira — a mesma fronteira já registrada
 * em `cash-flow/utils/budget-usage.ts` e `goals/utils/goal-progress.ts`.
 *
 * A validação de verdade continua na API, que recusa com 400 qualquer meta
 * que faria a soma passar de 100% ("A soma das metas ativas ultrapassaria
 * 100%"). O que sai daqui nunca autoriza nem bloqueia nada sozinho: se
 * divergir da API, quem manda é a API.
 */
export function allocatedPercentage(targets: readonly AllocationTarget[]): number {
  return targets.reduce((total, target) => total + Number(target.targetPercentage), 0);
}

/** Quanto ainda pode ser alocado, em pontos percentuais. */
export function freePercentage(targets: readonly AllocationTarget[]): number {
  return Math.max(0, 100 - allocatedPercentage(targets));
}

/** Percentual formatado: `"30.00"` → `30%`, `"15.50"` → `15,5%`. */
export function formatPercentage(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return '—';
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(numeric)}%`;
}

/** Alvos de classe ainda livres, para o formulário não oferecer duplicata. */
export function availableClasses(targets: readonly AllocationTarget[]): AssetClass[] {
  const used = new Set(targets.map((target) => target.assetClass).filter(Boolean));
  return (Object.keys(ASSET_CLASS_LABELS) as AssetClass[]).filter(
    (assetClass) => !used.has(assetClass),
  );
}

/**
 * Ativos ainda sem meta própria.
 *
 * Oferecer um alvo já usado faria a API responder **HTTP 500** (violação de
 * constraint vazando como erro genérico — ver CLAUDE.md, pendências de
 * backend). Filtrar aqui evita que o usuário encontre esse erro.
 */
export function availableAssets(
  targets: readonly AllocationTarget[],
  assets: readonly Asset[],
): Asset[] {
  const used = new Set(targets.map((target) => target.assetId).filter(Boolean));
  return assets.filter((asset) => !used.has(asset.id));
}

/**
 * A recomendação veio de uma meta do próprio ativo, ou da meta da classe?
 *
 * A resposta da simulação não diz: uma recomendação de meta de ativo e uma de
 * meta de classe que escolheu um ativo têm exatamente a mesma forma
 * (`assetId` + `assetTicker` preenchidos) — verificado na produção. A única
 * forma de distinguir é cruzar com as metas cadastradas, e a distinção importa
 * porque o texto muda: a meta de classe vale só para os ativos sem meta
 * própria, e dizer isso numa recomendação de meta própria seria errado.
 */
export function isAssetTarget(
  targets: readonly AllocationTarget[],
  assetId: string | null,
): boolean {
  return !!assetId && targets.some((target) => target.assetId === assetId);
}

/** A classe tem algum ativo recortado dela por meta própria? */
export function classHasCarvedAssets(
  targets: readonly AllocationTarget[],
  assets: readonly Asset[],
  assetClass: AssetClass,
): boolean {
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  return targets.some((target) => target.assetId && byId.get(target.assetId)?.class === assetClass);
}
