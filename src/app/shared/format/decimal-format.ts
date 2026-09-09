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

/** As quatro partes de um valor, na ordem em que a locale as escreve. */
export interface MoneyParts {
  /** `-` ou `−`, ou vazio. Fica FORA da moeda: o sinal é do valor. */
  sign: string;
  /** `R$` com o espaço que a locale põe depois. Vazio quando não há valor. */
  currency: string;
  /** A parte INTEIRA com os separadores de milhar: `1.234`. É `—` sem valor. */
  number: string;
  /**
   * O SEPARADOR DECIMAL E AS CASAS: `,56`. Vazio quando não há casas — e ele
   * existe para o herói poder rebaixá-las, do jeito que o protótipo faz.
   *
   * ⚠️ **VEM COM O SEPARADOR DENTRO, de propósito.** Separado dele, quem
   * renderiza teria que decidir de que lado a vírgula fica — e a resposta é da
   * LOCALE, não de quem desenha. Junto, o pedaço é sempre colável ao anterior
   * sem regra nenhuma.
   */
  cents: string;
}

/**
 * O mesmo dinheiro de `formatMoney`, partido em sinal, moeda, parte inteira e
 * centavos.
 *
 * Existe para o herói poder rebaixar a moeda sem que ela dispute a linha com
 * o valor. Fora do herói o pipe `money` continua sendo o caminho — na coluna
 * a moeda não muda nada, e isso foi MEDIDO no espécime: a célula é bloco
 * alinhado à direita, então encolher o `R$` não move a borda um pixel.
 *
 * ---
 * NÃO PASSA POR `number`, E ESSA É A REGRA MAIS FIRME DO PROJETO
 *
 * A partição sai de `formatToParts`, que recebe a mesma string decimal que
 * `format` e devolve os pedaços já formatados. Em nenhum momento existe um
 * `parseFloat`, um `Number()` ou uma aritmética: o que entra é texto da API e
 * o que sai é texto. Um valor acima de 2^53 atravessa íntegro, e há teste
 * pelo negativo exatamente sobre isso.
 *
 * A ORDEM É A DA LOCALE, não a nossa. Em pt-BR um valor negativo se escreve
 * `-R$ 5,00`: o sinal vem ANTES da moeda. Por isso as partes saem separadas
 * em vez de dois pedaços — com dois, ou o sinal entrava no bloco da moeda e
 * era rebaixado junto (o sinal é do valor, não da moeda), ou a ordem virava
 * `R$ -5,00`, que não é como se escreve.
 */
export function formatMoneyParts(
  value: string | null | undefined,
  maxFractionDigits = 2,
  currency = 'BRL',
): MoneyParts {
  if (value === null || value === undefined || value === '') {
    return { sign: '', currency: '', number: '—', cents: '' };
  }

  const parts = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: Math.max(2, maxFractionDigits),
  }).formatToParts(asNumeric(value));

  const resultado: MoneyParts = { sign: '', currency: '', number: '', cents: '' };
  let comecouONumero = false;
  /*
   * ⚠️ A FRAÇÃO COMEÇA NO SEPARADOR, não no primeiro dígito depois dele.
   *
   * `formatToParts` devolve o separador como `decimal` e as casas como
   * `fraction`, em pedaços distintos. Ligar a chave só no `fraction` deixaria
   * a vírgula no bloco da parte inteira, e ela sairia no corpo cheio ao lado
   * de centavos rebaixados — a única marca que separa reais de centavos
   * ficaria do lado errado.
   */
  let comecouAFracao = false;

  for (const part of parts) {
    if (part.type === 'minusSign' && !comecouONumero) {
      resultado.sign += part.value;
      continue;
    }
    // O literal entre a moeda e o número pertence à moeda: é o espaço que a
    // locale escreve, e ele precisa ser rebaixado junto para não abrir um vão
    // grande demais entre um `R$` pequeno e o valor.
    if (!comecouONumero && (part.type === 'currency' || part.type === 'literal')) {
      resultado.currency += part.value;
      continue;
    }
    comecouONumero = true;
    if (part.type === 'decimal') comecouAFracao = true;
    if (comecouAFracao) resultado.cents += part.value;
    else resultado.number += part.value;
  }

  return resultado;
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
 * DECIMAL QUE NÃO É DINHEIRO NEM QUANTIDADE — taxa, percentual, tamanho de
 * arquivo.
 *
 * ---
 * POR QUE ISTO PRECISOU EXISTIR
 *
 * `formatMoney` e `formatQuantity` cobriam os dois casos que alguém lembrava
 * de formatar. Todo o resto ia CRU para a tela, porque a API entrega decimal
 * como string com PONTO — que é o formato certo do contrato (`"8.00"` não tem
 * ambiguidade entre máquinas, e é assim que o `DecimalSerializerInterceptor`
 * serializa) e o formato errado dentro de uma frase em português.
 *
 * Medido na tela em 08/09/2026, no mesmo card: `R$ 4.809,00` com vírgula e
 * `100.00%` com ponto, um embaixo do outro. Mais três em Projeção e na
 * importação. Nenhum tinha teste que lesse o texto.
 *
 * ---
 * O QUE ELE NÃO FAZ, DE PROPÓSITO
 *
 * **Não acrescenta `%`.** O símbolo é da frase, não do número — e o
 * percentual desta API vem em pontos percentuais (`"8.00"` é 8%), então
 * `style: 'percent'` do Intl multiplicaria por 100 e mostraria 800%.
 *
 * Formata a partir da STRING, sem passar por `number`, pela mesma razão de
 * `formatMoney`: `parseFloat` reintroduziria erro de ponto flutuante.
 */
export function formatDecimal(
  value: string | number | null | undefined,
  maxFractionDigits = 2,
  minFractionDigits = 0,
): string {
  if (value === null || value === undefined || value === '') return '—';
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: minFractionDigits,
    maximumFractionDigits: maxFractionDigits,
  }).format(asNumeric(String(value)));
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
