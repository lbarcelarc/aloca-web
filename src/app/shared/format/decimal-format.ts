/**
 * Formatação de valor a partir da **string** devolvida pela API.
 *
 * `Intl.NumberFormat` aceita string decimal e formata com precisão arbitrária,
 * sem passar por `number` — é o que permite cumprir a regra do projeto de nunca
 * converter valor monetário (`parseFloat` reintroduziria erro de ponto
 * flutuante). Verificado: `"12345678901234567890.99"` sai íntegro.
 *
 * `StringNumericLiteral` é um template literal type (`${number}`), então uma
 * `string` comum não é atribuível sem asserção. O valor vem da API como decimal
 * já validado; a asserção declara isso em vez de converter.
 */
function asNumeric(value: string): Intl.StringNumericLiteral {
  return value as Intl.StringNumericLiteral;
}

/**
 * Dinheiro em BRL. `maxFractionDigits` acima de 2 serve para preço com casas
 * significativas (`avgPrice` de cripto vem com 8): o próprio Intl apara os
 * zeros à direita, então `"200000.00000000"` sai `R$ 200.000,00` e
 * `"34.99900000"` sai `R$ 34,999`.
 */
export function formatMoney(
  value: string | null | undefined,
  maxFractionDigits = 2,
  currency = 'BRL',
): string {
  if (value === null || value === undefined || value === '') return '—';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: Math.max(2, maxFractionDigits),
  }).format(asNumeric(value));
}

/**
 * Quantidade de ativo, que sempre chega com 8 casas. Os zeros à direita são
 * aparados: `"100.00000000"` vira `100` e `"0.00350000"` vira `0,0035`.
 */
export function formatQuantity(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 8,
  }).format(asNumeric(value));
}

/**
 * O valor SEM o sinal, por corte de string.
 *
 * O saldo de uma conta de cartão é negativo porque é dívida — e sob o rótulo
 * "Dívida" isso vira dívida negativa, que lê como crédito. Três telas mostram o
 * mesmo conceito: a Início a partir de `creditCardDebt` (que a API já devolve
 * positivo) e Faturas e Ajustes › Contas a partir de `currentBalance` (que vem
 * negativo). Sem isto, o mesmo número aparecia com sinais opostos conforme a
 * tela.
 *
 * NÃO passa por `number`: tirar o sinal é remover um caractere, e
 * `Math.abs(parseFloat(...))` reintroduziria erro de ponto flutuante em cima de
 * um valor que a API mandou exato.
 */
export function absDecimalText(value: string): string {
  const trimmed = value.trim();
  return trimmed.startsWith('-') ? trimmed.slice(1) : trimmed;
}

interface DecimalParts {
  negative: boolean;
  int: string;
  frac: string;
}

function splitDecimal(value: string): DecimalParts {
  const trimmed = value.trim();
  const negative = trimmed.startsWith('-');
  const unsigned = negative || trimmed.startsWith('+') ? trimmed.slice(1) : trimmed;
  const [int = '', frac = ''] = unsigned.split('.');
  // Zeros à esquerda saem para que a comparação por comprimento valha, e o
  // vazio de ".50" vira "0" para não sair menor que "0.50" por ter 0 dígitos.
  return { negative, int: int.replace(/^0+(?=\d)/, '') || '0', frac };
}

function hasDigits(parts: DecimalParts): boolean {
  return /[1-9]/.test(parts.int + parts.frac);
}

function compareMagnitude(left: DecimalParts, right: DecimalParts): -1 | 0 | 1 {
  if (left.int.length !== right.int.length) return left.int.length > right.int.length ? 1 : -1;
  if (left.int !== right.int) return left.int > right.int ? 1 : -1;
  const size = Math.max(left.frac.length, right.frac.length);
  const leftFrac = left.frac.padEnd(size, '0');
  const rightFrac = right.frac.padEnd(size, '0');
  if (leftFrac === rightFrac) return 0;
  return leftFrac > rightFrac ? 1 : -1;
}

/**
 * Compara dois decimais da API COMO TEXTO: -1 se `a < b`, 0 se iguais, 1 se
 * `a > b`.
 *
 * Existe porque três frases da tela afirmam uma comparação ("a dívida é maior
 * que a fatura") e afirmar sem comparar é como a Início passou a dizer que
 * R$ 0,00 era maior que R$ 455,00. Comparar exige um lado a lado, e o projeto
 * não converte dinheiro para `number` — nem para decidir um `@if`, porque a
 * escala fixa da API (`"455.00"`, `"34.90000000"`) é justamente o que
 * `parseFloat` estraga em silêncio.
 *
 * A comparação é por magnitude e depois por sinal. `"-0.00"` e `"0.00"` são o
 * MESMO número: sem essa guarda, zero negativo — que é o que um cartão sem
 * dívida devolve — sairia menor que zero e escolheria a frase errada.
 */
export function compareDecimalText(a: string, b: string): -1 | 0 | 1 {
  const left = splitDecimal(a);
  const right = splitDecimal(b);
  const magnitude = compareMagnitude(left, right);
  if (magnitude === 0) {
    if (left.negative === right.negative || !hasDigits(left)) return 0;
    return left.negative ? -1 : 1;
  }
  if (left.negative !== right.negative) return left.negative ? -1 : 1;
  if (left.negative) return magnitude === 1 ? -1 : 1;
  return magnitude;
}
