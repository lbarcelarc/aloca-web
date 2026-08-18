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
