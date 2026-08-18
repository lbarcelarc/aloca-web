import { Position } from '../../../core/models/portfolio.models';
import { FixedIncomeApplication } from '../../../core/models/fixed-income.models';
import { WalletAssignment } from '../../../core/models/wallet.models';

/**
 * Monta o conteúdo de uma carteira cruzando o que a API devolve em três
 * lugares diferentes:
 *
 * - `/wallets/assignments` diz **quais** pares ativo+custodiante pertencem à
 *   carteira, mas só com ids;
 * - `/portfolio/positions` diz **quanto** tem em cada par, já com o ativo e o
 *   custodiante embutidos;
 * - `/fixed-income/applications` traz o `walletId` no próprio registro.
 *
 * Nada aqui soma dinheiro: o cruzamento é por id, e cada valor exibido é o que
 * a API mandou para aquela posição.
 */

/** Uma posição da carteira, já com o que a listagem de posições sabe dela. */
export interface WalletItem {
  assignment: WalletAssignment;
  /** `null` quando a posição sumiu da listagem (ver `itemsOf`). */
  position: Position | null;
}

/** Chave do par que identifica uma posição. */
function key(assetId: string, custodianId: string): string {
  return `${assetId}::${custodianId}`;
}

/**
 * Uma posição vendida por inteiro **continua atribuída** à carteira: some da
 * listagem padrão de posições, mas o vínculo sobrevive e ainda impede a
 * exclusão da carteira (verificado na produção). Por isso a tela carrega
 * posições com `includeZero=true` — e mesmo assim `position` pode vir `null` se
 * a API deixar de conhecer o par, caso em que a linha aparece identificada só
 * pelos ids, nunca escondida.
 */
export function itemsOf(
  walletId: string,
  assignments: readonly WalletAssignment[],
  positions: readonly Position[],
): WalletItem[] {
  const byPair = new Map(
    positions.map((position) => [key(position.asset.id, position.custodian.id), position]),
  );

  return assignments
    .filter((assignment) => assignment.walletId === walletId)
    .map((assignment) => ({
      assignment,
      position: byPair.get(key(assignment.assetId, assignment.custodianId)) ?? null,
    }));
}

/** Aplicações de renda fixa **ativas** da carteira — as resgatadas não contam. */
export function applicationsOf(
  walletId: string,
  applications: readonly FixedIncomeApplication[],
): FixedIncomeApplication[] {
  return applications.filter(
    (application) => application.walletId === walletId && application.status === 'ATIVA',
  );
}

/**
 * O que a carteira contém, na mesma contagem que a API usa para recusar a
 * exclusão: posições atribuídas (inclusive as zeradas) e aplicações ativas.
 */
export interface WalletCounts {
  positions: number;
  applications: number;
  total: number;
}

export function countsOf(
  walletId: string,
  assignments: readonly WalletAssignment[],
  applications: readonly FixedIncomeApplication[],
): WalletCounts {
  const positions = assignments.filter((assignment) => assignment.walletId === walletId).length;
  const active = applicationsOf(walletId, applications).length;
  return { positions, applications: active, total: positions + active };
}

/**
 * Posição zerada — ativo vendido por inteiro. Teste textual sobre a string da
 * API: `"0.00000000"` não tem nenhum dígito diferente de zero. Evita converter
 * quantidade para `number` só para comparar com zero.
 */
export function isZeroed(position: Position | null): boolean {
  return !!position && !/[1-9]/.test(position.quantity);
}
