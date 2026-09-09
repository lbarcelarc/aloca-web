/**
 * AS FRASES DISTINTAS DE UMA LISTA DE NOTAS DA API, sem promover a de um
 * ponto a legenda de todos.
 *
 * As frases da API são a MESMA sentença mais as cláusulas daquele mês (ex.:
 * "; 1 posição entrou pelo custo"). Listar as duas repetia o parágrafo
 * inteiro na tela — visto na validação de 30/08/2026 —, e aviso repetido é
 * aviso que se aprende a ignorar.
 *
 * **Quando a mais curta é PREFIXO de todas as outras**, ela é o que vale para
 * a série inteira e é a única mostrada: as cláusulas que sobram são do mês e
 * já estão na linha dele. Se não for prefixo, elas dizem coisas diferentes e
 * todas aparecem — o que não pode acontecer é uma frase de um ponto valer por
 * todos.
 *
 * ⚠️ **Deduplicar por string exata NÃO deduplica SENTIDO**, e é por isso que
 * este arquivo existe em vez de um `new Set` no componente.
 *
 * Extraído em 09/09/2026, quando a comparação com o CDI virou o SEGUNDO
 * consumidor: as recusas do benchmark têm exatamente a mesma forma (uma
 * sentença comum, uma cláusula por mês), e uma segunda implementação
 * divergiria na primeira mudança.
 */
export function frasesDistintas(notas: readonly (string | null | undefined)[]): string[] {
  const frases = [...new Set(notas.filter((n): n is string => Boolean(n)))];
  if (frases.length < 2) return frases;

  const menor = frases.reduce((a, b) => (a.length <= b.length ? a : b));
  const nucleo = menor.replace(/\.$/, '');
  return frases.every((frase) => frase.startsWith(nucleo)) ? [menor] : frases;
}
