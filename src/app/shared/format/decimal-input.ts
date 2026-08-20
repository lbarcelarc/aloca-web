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
  return value;
}

/** Validação lexical do que foi digitado — não compara grandeza nenhuma. */
export function decimalValidator(control: AbstractControl): ValidationErrors | null {
  const value = (control.value ?? '') as string;
  if (value.trim() === '') return null;
  return DECIMAL.test(value.trim()) ? null : { decimal: true };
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
 * As casas decimais são limitadas a 8, que é a maior escala que a API usa
 * (quantidade de cripto). Quem exagerar além do que o campo aceita é barrado
 * pelo `decimalValidator` e pela própria API — a máscara não valida, só
 * apresenta.
 */
export function maskDecimalBR(raw: string): string {
  const [whole, ...rest] = raw.replace(/\./g, ',').split(',');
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
