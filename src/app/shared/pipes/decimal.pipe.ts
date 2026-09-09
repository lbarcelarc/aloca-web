import { Pipe, PipeTransform } from '@angular/core';
import { formatDecimal } from '../format/decimal-format';

/**
 * Decimal que não é dinheiro nem quantidade — taxa, percentual, tamanho.
 *
 * Ver `shared/format/decimal-format.ts` para o porquê da formatação por
 * string, e por que ele NÃO acrescenta o `%`: o símbolo é da frase.
 */
@Pipe({ name: 'decimal' })
export class DecimalPipe implements PipeTransform {
  transform(
    value: string | number | null | undefined,
    maxFractionDigits = 2,
    minFractionDigits = 0,
  ): string {
    return formatDecimal(value, maxFractionDigits, minFractionDigits);
  }
}
