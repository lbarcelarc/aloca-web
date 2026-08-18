import { describe, expect, it } from 'vitest';
import {
  fullDate,
  isValidMonth,
  monthLabel,
  monthOf,
  safeMonth,
  shiftMonth,
  shortDate,
  toApiMonth,
} from './month';

describe('month', () => {
  it('valida o formato YYYY-MM', () => {
    expect(isValidMonth('2026-08')).toBe(true);
    expect(isValidMonth('2026-13')).toBe(false);
    expect(isValidMonth('2026-00')).toBe(false);
    expect(isValidMonth('2026-8')).toBe(false);
    expect(isValidMonth(null)).toBe(false);
  });

  it('cai no mês corrente quando a URL traz lixo', () => {
    expect(safeMonth('não-é-mês')).toMatch(/^\d{4}-\d{2}$/);
    expect(safeMonth('2026-08')).toBe('2026-08');
  });

  it('manda o dia 1 para a API', () => {
    expect(toApiMonth('2026-08')).toBe('2026-08-01');
  });

  it('extrai o mês de uma data', () => {
    expect(monthOf('2026-08-10')).toBe('2026-08');
    expect(monthOf('2026-08-10T14:30:00.000Z')).toBe('2026-08');
  });

  it('desloca o mês atravessando o ano nos dois sentidos', () => {
    expect(shiftMonth('2026-08', 1)).toBe('2026-09');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-08', 12)).toBe('2027-08');
    expect(shiftMonth('2026-08', -20)).toBe('2024-12');
  });

  it('rotula o mês em português', () => {
    expect(monthLabel('2026-08')).toBe('Agosto de 2026');
    expect(monthLabel('2026-01')).toBe('Janeiro de 2026');
  });

  it('formata datas sem reinterpretar fuso', () => {
    // Um `new Date('2026-08-01')` viraria 31/07 em fuso negativo — daí o corte
    // textual em vez de conversão.
    expect(shortDate('2026-08-01')).toBe('01/08');
    expect(fullDate('2026-08-01')).toBe('01/08/2026');
  });
});
