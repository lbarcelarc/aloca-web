/**
 * Soma valores monetários em CENTAVOS INTEIROS.
 *
 * A API devolve toda string com escala fixa de duas casas (é o que o
 * `DecimalSerializerInterceptor` garante), então `"12.34"` vira 1234 sem
 * ambiguidade e a soma acontece em inteiro.
 *
 * ⚠️ **A JUSTIFICATIVA NÃO É "SENÃO O FLOAT ERRA AQUI", e a diferença
 * importa para quem for tentado a simplificar isto.** Medido em 02/09/2026:
 * `values.reduce((a, v) => a + Number(v), 0).toFixed(2)` dá o MESMO resultado
 * em 2,8 milhões de casos aleatórios de 2 a 8 parcelas em magnitude de app —
 * zero contraexemplo. O `toFixed` absorve o erro, porque ele só passa de meio
 * centavo em magnitudes que este app não alcança.
 *
 * O que sustenta a versão inteira são duas coisas, nenhuma delas "o float
 * erraria": a regra do projeto é não passar dinheiro por `number` do JS, e
 * uma soma que só está certa porque o arredondamento final a salva é uma
 * soma cuja correção depende de um detalhe que ninguém está olhando. O custo
 * de não depender disso são doze linhas.
 *
 * ⚠️ **ELA MORAVA DENTRO DE `spending-block.component.ts`**, porque na época
 * era a única aritmética de dinheiro do front. Deixou de ser quando o ledger
 * de Lançamentos passou a somar o total de cada dia: uma segunda cópia da
 * partição de centavos divergiria da primeira na hora de tratar sinal ou
 * escala, e a que fica errada é sempre a que ninguém está olhando.
 *
 * O teste desta função reflete isso — ele afirma aritmética exata de
 * centavos, e NÃO afirma ter pegado um erro de float que não existe nesta
 * escala. Um teste com nome de garantia que a implementação errada também
 * passa é pior que teste nenhum.
 */
export function sumCents(values: readonly string[]): string {
  const cents = values.reduce((acc, value) => {
    const [whole = '0', fraction = ''] = value.trim().split('.');
    const sign = whole.startsWith('-') ? -1 : 1;
    const digits = Math.abs(Number(whole)) * 100 + Number(fraction.padEnd(2, '0').slice(0, 2));
    return acc + sign * digits;
  }, 0);
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}
