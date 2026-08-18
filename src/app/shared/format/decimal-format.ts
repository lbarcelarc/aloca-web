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
