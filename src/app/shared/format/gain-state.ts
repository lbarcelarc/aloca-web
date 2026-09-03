import type { SnapshotMonthlyGain } from '../../core/models/patrimony.models';

/**
 * O estado do ganho do mês, e os TRÊS são diferentes.
 *
 * - **`value`**: há ganho calculado.
 * - **`absent`**: não há mês anterior — ganho precisa de dois, e não existe
 *   conserto. Tratá-lo como recusa poria um alerta sobre o estado normal de
 *   toda série que começa.
 * - **`refused`**: houve troca de base entre os pontos, ou o mês anterior
 *   falta. Tem causa, tem frase (`refusedBecause`) e quase sempre tem saída.
 *
 * ⚠️ **O que separa `absent` de `refused` é `previousMonth`, não `value`.**
 * Os dois têm `value` nulo, e confundi-los é o erro fácil: um pede alerta, o
 * outro pede silêncio.
 *
 * Mora aqui, e não no componente da série, porque a Início passou a receber o
 * mesmo bloco em `dashboard/summary` — duas classificações do mesmo dado
 * divergiriam na primeira mudança, e a que fica errada é sempre a que ninguém
 * está olhando.
 */
export type GainState = 'value' | 'absent' | 'refused';

export function gainStateOf(
  gain: SnapshotMonthlyGain | null | undefined,
): GainState {
  if (!gain) return 'absent';
  if (gain.value !== null) return 'value';
  return gain.previousMonth === null ? 'absent' : 'refused';
}
