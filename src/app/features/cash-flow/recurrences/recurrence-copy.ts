import { RecurrenceRule } from '../../../core/models/recurrence.models';
import { monthLabel, monthOf } from '../../../shared/format/month';

/**
 * As frases da tela de recorrentes que dependem do dado, num arquivo só.
 *
 * Elas vivem fora do componente porque cada uma tem um teste que lê a frase
 * INTEIRA — e é essa a lição que esta série cobrou quatro vezes: os últimos
 * quatro defeitos desta base estavam em texto que nenhum teste lia por
 * inteiro, e os quatro foram vistos abrindo a tela, não rodando a suíte.
 */

/** "Todo mês" / "Todo ano" — o passo, na voz de quem usa. */
export function cadenceLabel(intervalMonths: number): string {
  if (intervalMonths === 1) return 'Todo mês';
  if (intervalMonths === 12) return 'Todo ano';
  // A API só emite 1 e 12 hoje; um passo novo não pode virar célula vazia.
  return `A cada ${intervalMonths} meses`;
}

/**
 * Até quando a regra vale, do jeito que o dono a definiu.
 *
 * As três formas são guardadas como ele as disse — data, contagem, ou nenhuma
 * das duas —, e a tela não converte uma na outra: "12 vezes" e "até dezembro"
 * são intenções diferentes, e trocá-las na exibição desfaria a distinção que
 * a API se deu ao trabalho de preservar.
 */
export function endLabel(rule: Pick<RecurrenceRule, 'endDate' | 'maxOccurrences'>): string {
  // `monthLabel` capitaliza para começo de frase; aqui o mês vem DEPOIS de
  // uma preposição, e "Até Março" é erro de português. A mesma escolha que o
  // orçamento já faz com `label().toLowerCase()`.
  if (rule.endDate) return `Até ${mesNaFrase(rule.endDate)}`;
  if (rule.maxOccurrences) {
    return rule.maxOccurrences === 1 ? 'Uma vez só' : `${rule.maxOccurrences} vezes`;
  }
  return 'Sem data para acabar';
}

/**
 * ⚠️ O HORIZONTE DITO NA VOZ DE QUEM USA, e o número vem do PAYLOAD.
 *
 * A tela não escreve "12 meses": o horizonte é provisório na API, com o
 * critério escrito, e recalibrá-lo lá não pode exigir deploy aqui. O que a
 * frase precisa dizer é que a série CONTINUA — sem isso, quem vir os
 * lançamentos pararem em setembro de 2027 conclui que a regra tem fim.
 */
export function horizonLabel(rule: RecurrenceRule): string {
  const ate = rule.horizon.materializedThrough;
  if (!ate) return 'Os lançamentos ainda não foram criados.';
  return `Lançamentos já criados até ${mesNaFrase(ate)}. Os meses seguintes aparecem conforme o tempo passa.`;
}

/** O mês por extenso, em minúscula, para ir DENTRO de frase. */
function mesNaFrase(date: string): string {
  return monthLabel(monthOf(date)).toLowerCase();
}
