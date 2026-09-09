import { formatDecimal } from './decimal-format';
/**
 * A PROPORÇÃO ENTRE DOIS VALORES, para desenhar contenção — e só para isso.
 *
 * ---- por que `BigInt`, e não `Number(a) / Number(b)` ----
 *
 * A regra mais firme do projeto é que valor monetário não vira `number`. Ela
 * existe porque a API já manda tudo em string com escala fixa, e converter
 * introduz erro de ponto flutuante em cima de um número que estava exato.
 *
 * Uma razão precisa de divisão, então a conta é feita sobre os CENTAVOS como
 * inteiro exato: as duas strings viram dígitos, a divisão é inteira em
 * `BigInt`, e só o RESULTADO — uma porcentagem, que é geometria e rótulo, não
 * dinheiro — vira `number`. Em ponto nenhum um valor monetário passa por
 * `Number` ou `parseFloat`.
 *
 * ---- quando NÃO há contenção ----
 *
 * Devolve `null` — e quem chama não desenha nada — em três casos:
 *
 *  - a parte é MAIOR que o todo: a contenção seria falsa. Na tela de faturas
 *    isso acontece de verdade, quando a dívida deixa de fora compras
 *    anteriores à entrada do cartão, e a tela já explica o caso em texto.
 *    Desenhar um traço ali seria número mentindo com aparência de rigor.
 *  - o todo é zero: não há do que ser parte.
 *  - qualquer dos dois é negativo: contenção entre sinais opostos não
 *    significa nada.
 */

export interface Contencao {
  /** 0 a 100, com duas casas — largura do traço interno. */
  percent: number;
  /** O rótulo já escrito, que é a ÚNICA legenda do traço. */
  label: string;
}

/** "1234.56" → 123456n. Sem `Number` em ponto nenhum. */
function centavos(valor: string): bigint | null {
  const limpo = valor.trim();
  if (!/^-?\d+(\.\d+)?$/.test(limpo)) return null;
  if (limpo.startsWith('-')) return null;
  const [inteira, decimal = ''] = limpo.split('.');
  const escala = (decimal + '00').slice(0, 2);
  return BigInt(inteira + escala);
}

export function contencao(parte: string, todo: string): Contencao | null {
  const p = centavos(parte);
  const t = centavos(todo);
  if (p === null || t === null || t === 0n || p > t) return null;

  // Duas casas de porcentagem, por divisão INTEIRA: 4,17% vira 417.
  const centesimos = (p * 10000n) / t;
  const percent = Number(centesimos) / 100;

  return { percent, label: rotulo(percent) };
}

/**
 * O RÓTULO É A LEGENDA DO TRAÇO, e por isso é curto.
 *
 * Medido na produção: aos 4,2% o traço tem 16px num telefone e o rótulo "nesta
 * fatura" tem 73px — quatro vezes e meia mais largo que a marca que ele nomeia.
 * "4%" tem 15px, praticamente a largura do traço. A proporção vira a própria
 * legenda, e o rótulo de texto some.
 *
 * Sem casas decimais até 99%: "4,17%" é precisão que ninguém usa para ler uma
 * barra. Abaixo de 1% arredondar daria "0%", que leria como nada — aí vale uma
 * casa.
 */
function rotulo(percent: number): string {
  // `toFixed(1).replace('.', ',')` era a versão à mão de `formatDecimal`, e
  // dava o resultado certo por acaso: só funciona porque abaixo de 1% não há
  // separador de milhar para o `replace` estragar.
  if (percent > 0 && percent < 1) return `${formatDecimal(percent, 1, 1)}%`;
  return `${Math.round(percent)}%`;
}
