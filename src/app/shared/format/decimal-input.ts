import { AbstractControl, ValidationErrors } from '@angular/forms';

/** Aceita "1234,56", "1.234,56", "1234.56" ou "0.00350000". */
const DECIMAL = /^\d{1,3}(\.\d{3})*(,\d+)?$|^\d+([.,]\d+)?$/;

/**
 * Normaliza o que foi digitado para o formato que a API espera, **sem passar
 * por `number`**: a regra do projeto é nunca converter valor monetário, e um
 * `parseFloat` aqui reintroduziria erro de ponto flutuante na borda de escrita.
 * A transformação é puramente textual.
 *
 * "1.234,56" → "1234.56" · "1234,56" → "1234.56" · "0.0035" → "0.0035"
 */
export function toApiDecimal(raw: string): string {
  const value = raw.trim();
  if (value.includes(',')) return value.replace(/\./g, '').replace(',', '.');
  // ⚠️ PONTO EM POSIÇÃO DE MILHAR, SEM VÍRGULA — o caso que corrompia
  // dinheiro por um fator de mil.
  //
  // `toDisplayDecimal("2000.00")` devolve `"2.000"` (a máscara pt-BR corta os
  // zeros e agrupa o milhar). Sem esta regra, essa string voltava intacta
  // para a API, que a lê como DUAS unidades: abrir a edição de uma conta de
  // R$ 2.000,00 e salvar sem tocar no campo gravava R$ 2,00. Com
  // "1.000.000" era pior — a string nem é decimal válido.
  //
  // A regra não é nova: é exatamente a exceção que `maskDecimalBR` já
  // documenta e aplica (`^\d{1,3}(\.\d{3})+$` é separador, não decimal).
  // Ela faltava só aqui, que é a ponta de ESCRITA — e por isso o defeito só
  // aparecia ao salvar.
  //
  // Não pega "1.5" nem "34.90": um ponto seguido de menos de três dígitos
  // continua sendo decimal, como sempre foi.
  if (/^\d{1,3}(\.\d{3})+$/.test(value)) return value.replace(/\./g, '');
  return value;
}

/** Validação lexical do que foi digitado — não compara grandeza nenhuma. */
export function decimalValidator(control: AbstractControl): ValidationErrors | null {
  const value = (control.value ?? '') as string;
  if (value.trim() === '') return null;
  return DECIMAL.test(value.trim()) ? null : { decimal: true };
}

/**
 * O ponto é DECIMAL ou separador de MILHAR?
 *
 * Decimal é o caso estreito: um único ponto com uma ou duas casas depois —
 * "1.5", "1234.56" — que é como alguém escreve centavos num teclado numérico.
 * Todo o resto é milhar: vários pontos, ou um ponto com três ou mais dígitos
 * atrás dele.
 *
 * O "três ou mais" cobre o estado INTERMEDIÁRIO da digitação, que é onde a
 * versão anterior quebrava: ao digitar 1234567, a máscara passa por "1.234" e
 * a tecla seguinte reentra como "1.2345" — quatro dígitos depois do ponto.
 */
function decimalDot(value: string): boolean {
  const parts = value.split('.');
  return parts.length === 2 && /^\d{1,2}$/.test(parts[1]);
}

/**
 * Máscara pt-BR aplicada ao que está sendo digitado: milhar com ponto,
 * decimal com vírgula.
 *
 * É TEXTUAL, como todo o resto do projeto — nenhuma conversão para `number`
 * acontece aqui, nem soma, nem arredondamento. A função reagrupa caracteres:
 * separa o que veio antes da primeira vírgula do que veio depois, joga fora o
 * que não for dígito e insere o ponto de milhar de três em três.
 *
 * O ponto digitado vira vírgula. Quem digita "1.234" num teclado numérico
 * quase sempre quer o separador decimal — e a alternativa (tratar como
 * milhar) faria "1.5" virar "15", que é errar por um fator de dez num campo
 * de dinheiro.
 *
 * COM UMA EXCEÇÃO, e ela é a razão de esta função ter quebrado dinheiro:
 * quando os pontos estão em posição de MILHAR (`^\d{1,3}(\.\d{3})+$`), eles
 * são separadores e saem. Sem isso a função não era idempotente sobre a
 * PRÓPRIA saída — e a diretiva a reaplica a cada tecla. Digitar "4250,80"
 * dava "4,25080": ao chegar em "4250" a máscara agrupava para "4.250", e a
 * tecla seguinte reentrava com esse ponto, que virava vírgula decimal.
 * Qualquer valor de mil para cima digitado com centavos era corrompido em
 * silêncio, por um fator de mil. O mesmo valia para colar "1.234,56" do
 * extrato do banco.
 *
 * "1.5" e "1234.56" continuam decimais — um ponto com uma ou duas casas é
 * como se escrevem centavos. Já "1.500" passa a ser mil e quinhentos, que é a
 * leitura pt-BR do que está escrito.
 *
 * As casas decimais são limitadas a 8, que é a maior escala que a API usa
 * (quantidade de cripto). Quem exagerar além do que o campo aceita é barrado
 * pelo `decimalValidator` e pela própria API — a máscara não valida, só
 * apresenta.
 */
export function maskDecimalBR(raw: string): string {
  // Havendo vírgula, ela é o separador decimal e todo ponto é milhar. Sem
  // vírgula, só o caso estreito de `decimalDot` vira vírgula.
  const normalized = raw.includes(',')
    ? raw.replace(/\./g, '')
    : decimalDot(raw)
      ? raw.replace('.', ',')
      : raw.replace(/\./g, '');

  const [whole, ...rest] = normalized.split(',');
  const digits = whole.replace(/\D/g, '');
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  if (rest.length === 0) return grouped;

  const decimals = rest.join('').replace(/\D/g, '').slice(0, 8);
  return `${grouped},${decimals}`;
}

/**
 * Onde o cursor deve ficar depois de remascarar.
 *
 * Contar POSIÇÃO não funciona: a máscara insere e remove pontos, e o cursor
 * andaria sozinho a cada milhar completado. O que se preserva é quantos
 * DÍGITOS existem à esquerda dele — essa contagem não muda quando o
 * separador aparece.
 */
export function caretAfterMask(masked: string, digitsBefore: number): number {
  if (digitsBefore <= 0) return 0;

  let seen = 0;
  for (let index = 0; index < masked.length; index++) {
    if (/\d/.test(masked[index])) seen++;
    if (seen === digitsBefore) return index + 1;
  }
  return masked.length;
}

/** Quantos dígitos existem antes de uma posição do texto. */
export function digitsBefore(value: string, position: number): number {
  return (value.slice(0, position).match(/\d/g) ?? []).length;
}

/**
 * Tira os zeros à direita da parte decimal, sem passar por `number`.
 *
 * A API devolve com escala fixa por tipo de campo — quantidade com 8 casas,
 * dinheiro com 2 —, então `"100.00000000"` e `"34.90000000"` são o normal.
 * Jogar isso direto num campo de digitação faria a pessoa apagar sete zeros
 * para corrigir um preço, e faria a máscara pt-BR ler os oito decimais como
 * separador de milhar. É recorte de texto, não arredondamento: nenhum dígito
 * significativo sai daqui.
 */
export function trimDecimalZeros(value: string): string {
  if (!value.includes('.')) return value;
  return value.replace(/\.?0+$/, '') || '0';
}

/**
 * Valor da API pronto para entrar num campo com `appDecimalMask`.
 *
 * `"1234.56"` → `"1.234,56"` · `"100.00000000"` → `"100"`.
 */
export function toDisplayDecimal(value: string | null): string {
  if (value === null || value.trim() === '') return '';
  return maskDecimalBR(trimDecimalZeros(value.trim()));
}

/**
 * Os dois textos representam o MESMO número?
 *
 * Comparação, não cálculo: nada é somado, arredondado nem convertido para
 * `number` — a regra do projeto continua valendo. Só normaliza a grafia
 * (zeros à esquerda e à direita) e compara caractere a caractere.
 *
 * Existe por causa da escala fixa da API: o campo mostra `"34,9"`, a pessoa
 * não toca nele, e o valor original é `"34.90000000"`. Sem esta comparação,
 * toda edição mandaria `unitPrice` de volta como se tivesse sido alterado —
 * o que, num contrato onde a presença da chave é significativa, é o mesmo
 * erro de mandar `cashAccountId` sem querer.
 */
export function sameDecimalText(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a === b;
  return normalizeDecimalText(a) === normalizeDecimalText(b);
}

function normalizeDecimalText(value: string): string {
  const trimmed = trimDecimalZeros(value.trim());
  const negative = trimmed.startsWith('-');
  const digits = (negative ? trimmed.slice(1) : trimmed).replace(/^0+(?=\d)/, '');
  return `${negative ? '-' : ''}${digits}`;
}
