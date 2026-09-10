/**
 * A COLISÃO DE FATURA, dita antes do envio.
 *
 * A API recusa com 400 uma regra de CARTÃO que comece depois do dia 28, e a
 * razão é fevereiro: com fechamento no dia 28 e início no dia 29, a cobrança
 * de 29/01 passa do fechamento e cai na fatura que fecha em 28/02 — e a de
 * fevereiro, clampada para 28/02, cai NA MESMA. Duas cobranças numa fatura só
 * é o comportamento certo de um cartão de verdade, e não cabe no modelo, onde
 * a ocorrência é uma por (regra, mês de fatura).
 *
 * ⚠️ **Esta é a única recusa do bloco que acontece com o FORMULÁRIO ABERTO**,
 * e por isso ela é dita aqui e não só traduzida depois do erro. Não é
 * duplicar regra de negócio: o 400 continua sendo a garantia — a frase dele é
 * renderizada como veio se chegar —, e o que muda é o MOMENTO em que a pessoa
 * descobre. Descobrir escolhendo a data é conserto; descobrir depois de
 * apertar Salvar é retrabalho.
 *
 * O limite mora aqui e num lugar só: espalhado como `> 28` no template e no
 * componente, o próximo formulário nasceria sem.
 */
export const CARD_MAX_START_DAY = 28;

/** `true` só quando dá para afirmar: data ilegível não é recusa. */
export function isCardStartDayInvalid(startDate: string | null | undefined): boolean {
  const dia = dayOf(startDate);
  return dia !== null && dia > CARD_MAX_START_DAY;
}

/**
 * A frase, com a razão junto. "Escolha um dia até 28" sem o porquê vira regra
 * arbitrária, e regra arbitrária é a que o usuário tenta contornar.
 */
export function cardStartDayRefusal(): string {
  return (
    `Em cartão, escolha um dia até ${CARD_MAX_START_DAY}: fevereiro não tem os dias ` +
    '29 a 31, e a cobrança desse mês cairia na mesma fatura que a do mês ' +
    'anterior — duas cobranças numa fatura só.'
  );
}

function dayOf(startDate: string | null | undefined): number | null {
  if (!startDate) return null;
  const match = /^\d{4}-\d{2}-(\d{2})$/.exec(startDate);
  if (!match) return null;
  const dia = Number(match[1]);
  return Number.isFinite(dia) ? dia : null;
}
