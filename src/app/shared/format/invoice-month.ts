/**
 * Qual fatura é a CORRENTE — a que se vai pagar agora.
 *
 * A fatura é identificada pelo mês em que VENCE (ver a convenção que a API
 * manda em cada payload). A corrente é, então, a primeira cujo vencimento
 * ainda não passou: se hoje é dia 24 e o cartão vence dia 5, a de agosto já
 * venceu e a corrente é a de setembro.
 *
 * Isto mora aqui, e não dentro de uma tela, porque duas telas respondem à
 * mesma pergunta: a Início mostra a fatura corrente e a tela de Faturas abre
 * nela. Duas contas separadas divergiriam no dia do vencimento — justamente
 * quando o número importa.
 *
 * Deriva do `dueDay` em vez de pedir a lista de meses à API: a lista custa uma
 * requisição a mais por cartão, e o mês de vencimento é aritmética de
 * calendário, não dinheiro. Nenhum valor é calculado aqui.
 */
export function currentInvoiceMonth(dueDay: number, today = new Date()): string {
  const year = today.getFullYear();
  const month = today.getMonth();
  // Vencimento ainda por vir neste mês? Então a fatura corrente é a deste mês.
  const thisMonth = today.getDate() <= dueDay;
  const target = new Date(Date.UTC(year, thisMonth ? month : month + 1, 1));
  return `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, '0')}`;
}
