/**
 * A IDADE de uma cotação, a partir do instante do PREGÃO.
 *
 * ---
 * POR QUE ISTO EXISTE, E POR QUE NÃO DIZ "ATUALIZADO AGORA"
 *
 * `priceAsOf` é quando o mercado NEGOCIOU aquele preço — não quando a API
 * perguntou. Numa segunda de manhã ele é de sexta, e numa quarta-feira de
 * feriado é de terça. Escrever "atualizado agora" porque a consulta acabou
 * de acontecer transformaria a idade do dado em frescor inventado: o
 * número seria velho e a tela diria que é novo.
 *
 * Por isso a saída sempre CARREGA A DATA. O texto relativo ("hoje",
 * "ontem") é conveniência de leitura e vem ao lado, nunca no lugar.
 */
export function quoteAgeLabel(priceAsOf: string, now = new Date()): string {
  const quoted = new Date(priceAsOf);
  if (Number.isNaN(quoted.getTime())) return '';

  const data = quoted.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  });
  const hora = quoted.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  // A DATA ENTRA EM TODOS OS RAMOS, inclusive no de hoje. "hoje às 17:05"
  // parece completo e não é: quem olha a tela amanhã de manhã, sem
  // recarregar, lê "hoje" sobre um preço de ontem. A data é o que não
  // envelhece junto com a página.
  const dias = wholeDaysBetween(quoted, now);
  if (dias <= 0) return `hoje, ${data} às ${hora}`;
  if (dias === 1) return `ontem, ${data} às ${hora}`;
  return `${data} às ${hora}`;
}

/**
 * Dias INTEIROS de calendário entre as duas datas, não a diferença em
 * milissegundos dividida por 24h.
 *
 * A diferença importa: às 9h de segunda, uma cotação de sexta às 18h tem 63
 * horas — "2,6 dias" —, e arredondar isso daria 3. São TRÊS datas de
 * calendário atrás no relógio e DUAS no calendário, e é o calendário que a
 * pessoa lê.
 */
function wholeDaysBetween(from: Date, to: Date): number {
  const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const b = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((b - a) / 86_400_000);
}
