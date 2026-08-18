import { describe, expect, it } from 'vitest';
import { TaxAssessment } from '../../../core/models/tax.models';
import { carriedForwardNote, exemptionNote, hasValue, isLoss, lossNote } from './tax-notes';

function assessment(overrides: Partial<TaxAssessment> = {}): TaxAssessment {
  return {
    totalSold: '45000.00',
    grossResult: '7000.00',
    isExempt: false,
    lossCarriedForward: '0.00',
    taxableGain: '7000.00',
    taxDue: '1050.00',
    lossCarriedToNextMonth: '0.00',
    ...overrides,
  };
}

describe('tax-notes', () => {
  it('detecta valor relevante sem converter dinheiro para número', () => {
    expect(hasValue('0.00')).toBe(false);
    expect(hasValue('1050.00')).toBe(true);
    expect(hasValue(null)).toBe(false);
  });

  it('reconhece prejuízo pelo sinal, sem aritmética', () => {
    expect(isLoss('-20000.00')).toBe(true);
    expect(isLoss('7000.00')).toBe(false);
    expect(isLoss('0.00')).toBe(false);
  });

  it('explica a isenção citando o limite da classe', () => {
    // Resposta real de fevereiro: vendeu 4.500, lucrou 700, isento.
    const isento = assessment({
      totalSold: '4500.00',
      grossResult: '700.00',
      isExempt: true,
      taxableGain: '0.00',
      taxDue: '0.00',
    });

    expect(exemptionNote(isento, 'ACOES')).toContain('R$ 20 mil');
    expect(exemptionNote(isento, 'ACOES')).toContain('ações e BDR');
    expect(exemptionNote(isento, 'CRYPTO')).toContain('R$ 35 mil');
  });

  it('só explica isenção quando a API marcou o mês como isento', () => {
    // O veredito é da API: o front nunca compara totalSold com limite.
    expect(exemptionNote(assessment(), 'ACOES')).toBe('');
  });

  it('explica o destino do prejuízo do mês', () => {
    const comPrejuizo = assessment({
      grossResult: '-20000.00',
      taxableGain: '0.00',
      taxDue: '0.00',
      lossCarriedToNextMonth: '20000.00',
    });

    expect(lossNote(comPrejuizo)).toContain('abate lucros futuros da mesma modalidade');
    expect(lossNote(assessment())).toBe('');
  });

  it('avisa quando o lucro do mês já veio abatido por prejuízo anterior', () => {
    expect(carriedForwardNote(assessment({ lossCarriedForward: '5000.00' }))).toContain(
      'prejuízo acumulado de meses anteriores',
    );
    expect(carriedForwardNote(assessment())).toBe('');
  });
});
