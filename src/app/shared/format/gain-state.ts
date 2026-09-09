import type { SnapshotMonthlyGain } from '../../core/models/patrimony.models';

/**
 * O estado do ganho do mês, e os QUATRO são diferentes.
 *
 * - **`value`**: há ganho calculado E taxa apurada.
 * - **`value-sem-taxa`**: há ganho calculado e a RENTABILIDADE não é
 *   apurável. O número em reais é verdadeiro; só o quociente não existe.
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
 * ⚠️ **E o que separa `value` de `value-sem-taxa` é a AUSÊNCIA DA TAXA, não
 * uma falha do mês.** Este é o estado novo e o que se erra: mandá-lo para
 * `refused` poria marca de atenção sobre uma linha que tem número, e o
 * `refusedBecause` que a tela mostraria ali é NULO — a razão da taxa mora em
 * `percentRefusedBecause`, que a API só preenche quando o ganho existe.
 * Justamente por isso as duas frases nunca aparecem juntas, e a tela não
 * duplica a explicação.
 *
 * Mora aqui, e não no componente da série, porque a Início passou a receber o
 * mesmo bloco em `dashboard/summary` — duas classificações do mesmo dado
 * divergiriam na primeira mudança, e a que fica errada é sempre a que ninguém
 * está olhando.
 */
export type GainState = 'value' | 'value-sem-taxa' | 'absent' | 'refused';

export function gainStateOf(gain: SnapshotMonthlyGain | null | undefined): GainState {
  if (!gain) return 'absent';
  // ⚠️ A pergunta da taxa vive DENTRO do ramo do ganho, e não antes dele: sem
  // ganho não há taxa a recusar, e a API deixa `percentRefusedBecause` nulo
  // exatamente ali. Testado nos dois sentidos.
  if (gain.value !== null) {
    // ⚠️ O DISCRIMINADOR É `percent`, não `percentRefusedBecause`.
    //
    // Sob o contrato os dois concordam — taxa nula vem com razão escrita. Se
    // divergirem, esta ordem é a que não quebra a TELA: com a razão como
    // discriminador, um `percent` nulo sem frase cairia em `value` e o
    // template renderizaria "rentabilidade de %", uma frase partida. Ao
    // contrário, cai em `value-sem-taxa` e a frase da razão simplesmente não
    // aparece — que é o pior caso aceitável.
    return gain.percent === null ? 'value-sem-taxa' : 'value';
  }
  return gain.previousMonth === null ? 'absent' : 'refused';
}
