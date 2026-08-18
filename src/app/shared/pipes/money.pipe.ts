import { Pipe, PipeTransform } from '@angular/core';
import { formatMoney } from '../format/decimal-format';

/** Ver `shared/format/decimal-format.ts` para o porquê da formatação por string. */
@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(value: string | null | undefined, maxFractionDigits = 2, currency = 'BRL'): string {
    return formatMoney(value, maxFractionDigits, currency);
  }
}
