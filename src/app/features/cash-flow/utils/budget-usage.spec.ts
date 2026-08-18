import { describe, expect, it } from 'vitest';
import { usageBarWidth, usageLabel, usageLevel, usageRatio } from './budget-usage';

describe('budget-usage', () => {
  it('calcula a razão gasto/limite', () => {
    expect(usageRatio('333.33', '500.00')).toBeCloseTo(0.66666, 4);
    expect(usageRatio('0.00', '500.00')).toBe(0);
  });

  it('devolve null quando não há divisão possível', () => {
    expect(usageRatio('100.00', '0.00')).toBeNull();
    expect(usageRatio('100.00', null)).toBeNull();
    expect(usageRatio(null, '500.00')).toBeNull();
    expect(usageRatio('100.00', 'abc')).toBeNull();
  });

  it('limita a largura da barra a 100%, mas não o rótulo', () => {
    const estourado = usageRatio('750.00', '500.00');
    expect(usageBarWidth(estourado)).toBe(100);
    expect(usageLabel(estourado)).toBe('150%');
  });

  it('classifica a faixa de consumo', () => {
    expect(usageLevel(usageRatio('100.00', '500.00'))).toBe('ok');
    expect(usageLevel(usageRatio('400.00', '500.00'))).toBe('near');
    expect(usageLevel(usageRatio('500.00', '500.00'))).toBe('near');
    expect(usageLevel(usageRatio('500.01', '500.00'))).toBe('over');
    expect(usageLevel(null)).toBe('ok');
  });

  it('mostra traço quando não há razão', () => {
    expect(usageLabel(null)).toBe('—');
    expect(usageBarWidth(null)).toBe(0);
  });
});
