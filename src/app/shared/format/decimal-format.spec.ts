import { formatMoney, formatQuantity } from './decimal-format';

/**
 * O Intl separa símbolo e número com espaço não separável (U+00A0). Trocar por
 * espaço comum deixa a expectativa legível sem esconder o resto do formato.
 */
function brl(value: string | null | undefined, maxFractionDigits?: number): string {
  return formatMoney(value, maxFractionDigits).replace(/\u00a0/g, ' ');
}

describe('formatação de valores vindos da API', () => {
  it('formata dinheiro em BRL a partir da string', () => {
    expect(brl('3499.90')).toBe('R$ 3.499,90');
    expect(brl('500.00')).toBe('R$ 500,00');
  });

  it('preserva precisão além do que um double aguenta', () => {
    // O ponto de formatar a partir da string: converter para number aqui
    // perderia dígitos silenciosamente.
    expect(brl('12345678901234567890.99')).toBe('R$ 12.345.678.901.234.567.890,99');
  });

  it('mostra casas significativas em preço, aparando zeros à direita', () => {
    expect(brl('200000.00000000', 8)).toBe('R$ 200.000,00');
    expect(brl('34.99900000', 8)).toBe('R$ 34,999');
    expect(brl('0.00012345', 8)).toBe('R$ 0,00012345');
  });

  it('formata quantidade sem zeros à direita', () => {
    expect(formatQuantity('100.00000000')).toBe('100');
    expect(formatQuantity('0.00350000')).toBe('0,0035');
  });

  it('devolve travessão para valor ausente', () => {
    expect(formatMoney(null)).toBe('—');
    expect(formatQuantity(undefined)).toBe('—');
  });
});
