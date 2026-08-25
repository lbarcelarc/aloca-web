import { absDecimalText, compareDecimalText, formatMoney, formatQuantity } from './decimal-format';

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

describe('absDecimalText', () => {
  it('tira o sinal do saldo de cartão', () => {
    expect(absDecimalText('-455.00')).toBe('455.00');
    expect(absDecimalText('455.00')).toBe('455.00');
  });

  it('NÃO passa por number — a escala e os dígitos saem intactos', () => {
    // O teste pelo negativo do util: `Math.abs(parseFloat(x)).toString()`
    // devolveria "455" e "1.2345678901234568e+19" nestes dois casos.
    expect(absDecimalText('-455.00')).toBe('455.00');
    expect(absDecimalText('-12345678901234567890.99')).toBe('12345678901234567890.99');
    expect(absDecimalText('-34.90000000')).toBe('34.90000000');
  });
});

describe('compareDecimalText', () => {
  it('compara magnitude com escalas diferentes', () => {
    expect(compareDecimalText('455.00', '100.00')).toBe(1);
    expect(compareDecimalText('100.00', '455.00')).toBe(-1);
    expect(compareDecimalText('455.00', '455.0000')).toBe(0);
    expect(compareDecimalText('0.10', '0.9')).toBe(-1);
  });

  it('não compara por comprimento de string', () => {
    // "9.00" tem menos dígitos que "10.00" e é MENOR; a comparação
    // lexicográfica crua daria o contrário.
    expect(compareDecimalText('9.00', '10.00')).toBe(-1);
    expect(compareDecimalText('0100.00', '100.00')).toBe(0);
    expect(compareDecimalText('.50', '0.50')).toBe(0);
  });

  it('trata zero negativo como zero — é o que um cartão sem dívida devolve', () => {
    // O teste pelo negativo do caso que motivou a rodada: sem esta guarda,
    // "-0.00" sai menor que "0.00" e a tela escolhe a frase errada.
    expect(compareDecimalText('-0.00', '0.00')).toBe(0);
    expect(compareDecimalText('0.00', '-0.00')).toBe(0);
    expect(compareDecimalText('-0.00', '455.00')).toBe(-1);
  });

  it('ordena pelo sinal antes da magnitude', () => {
    expect(compareDecimalText('-455.00', '100.00')).toBe(-1);
    expect(compareDecimalText('-100.00', '-455.00')).toBe(1);
    expect(compareDecimalText('-455.00', '-455.00')).toBe(0);
  });

  it('preserva precisão além do que um double aguenta', () => {
    // Em `number` os dois viram o mesmo valor e a comparação daria 0.
    expect(compareDecimalText('12345678901234567890.99', '12345678901234567890.98')).toBe(1);
  });
});
