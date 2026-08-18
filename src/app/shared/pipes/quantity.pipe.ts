import { Pipe, PipeTransform } from '@angular/core';
import { formatQuantity } from '../format/decimal-format';

@Pipe({ name: 'quantity' })
export class QuantityPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return formatQuantity(value);
  }
}
