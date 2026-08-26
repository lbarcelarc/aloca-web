import { describe, expect, it } from 'vitest';
import {
  exemptionNote,
  formatRate,
  hasCharge,
  iofNote,
  irBracketLabel,
  irNote,
  isExempt,
  rateLabel,
} from './tax-notes';

describe('tax-notes', () => {
  it('reconhece os papéis isentos', () => {
    expect(isExempt('LCI')).toBe(true);
    expect(isExempt('LCA')).toBe(true);
    expect(isExempt('CDB')).toBe(false);
  });

  it('detecta retenção sem converter dinheiro para número', () => {
    expect(hasCharge('0.00')).toBe(false);
    expect(hasCharge('0.01')).toBe(true);
    expect(hasCharge('49.57')).toBe(true);
    expect(hasCharge(null)).toBe(false);
    expect(hasCharge('')).toBe(false);
  });

  it('legenda a faixa do IR pela alíquota que a API devolveu', () => {
    // Alíquotas observadas na produção.
    expect(irBracketLabel('22.50')).toBe('resgate em até 180 dias');
    expect(irBracketLabel('17.50')).toBe('resgate de 361 a 720 dias');
    expect(irBracketLabel('15')).toBe('resgate acima de 720 dias');
  });

  it('não inventa legenda para alíquota fora da tabela', () => {
    expect(irBracketLabel('12.00')).toBe('');
    expect(irBracketLabel('abc')).toBe('');
  });

  it('formata percentuais aparando zeros à direita', () => {
    expect(formatRate('22.50')).toBe('22,5%');
    expect(formatRate('13.6500')).toBe('13,65%');
    expect(formatRate('0.00')).toBe('0%');
    expect(formatRate(null)).toBe('—');
  });

  it('explica o IOF quando ele incide', () => {
    const note = iofNote('CDB', 13, '49.57');
    expect(note).toContain('13 dias após a aplicação');
    expect(note).toContain('zera a partir do 30º dia');
  });

  it('explica também a ausência de IOF', () => {
    expect(iofNote('CDB', 45, '0.00')).toBe('Resgate após o 30º dia: o IOF não incide.');
  });

  it('não fala de IOF em papel isento', () => {
    expect(iofNote('LCI', 8, '0.00')).toBe('');
    expect(irNote('LCA', '0.00', '0.00')).toBe('');
  });

  it('avisa que a base do IR já é líquida de IOF quando houve IOF', () => {
    const note = irNote('CDB', '22.50', '49.57');
    expect(note).toContain('resgate em até 180 dias');
    expect(note).toContain('já descontado do IOF');
  });

  it('omite a ressalva da base quando não houve IOF', () => {
    expect(irNote('CDB', '17.50', '0.00')).toBe('Tabela regressiva: resgate de 361 a 720 dias.');
  });

  it('explica a isenção em vez de mostrar zero sem contexto', () => {
    expect(exemptionNote('LCI')).toContain('isenta de IR e de IOF');
    expect(exemptionNote('CDB')).toBe('');
  });

  describe('rateLabel', () => {
    it('escreve o indexado como percentual do indexador, nunca ao ano', () => {
      expect(
        rateLabel({
          rateMode: 'INDEXED',
          contractedRate: null,
          indexPercentage: '115.0000',
          indexType: 'CDI',
        }),
      ).toBe('115% do CDI');
    });

    it('escreve a taxa resolvida com o "a.a." explícito', () => {
      expect(
        rateLabel({
          rateMode: 'RESOLVED',
          contractedRate: '13.6500',
          indexPercentage: null,
          indexType: 'CDI',
        }),
      ).toBe('13,65% a.a.');
    });

    /**
     * `rateMode` ausente é RESOLVED: é o default da API, e é o que responde
     * para toda linha gravada antes do CDI indexado.
     */
    it('trata rateMode ausente como taxa resolvida', () => {
      expect(
        rateLabel({
          contractedRate: '11.0000',
          indexPercentage: null,
          indexType: 'PREFIXADO',
        }),
      ).toBe('11% a.a.');
    });

    /**
     * Pelo negativo: o modo é consultado ANTES do valor. Invertida a ordem,
     * `contractedRate` nulo devolveria "—" para toda aplicação indexada.
     */
    it('não devolve travessão só porque não há taxa efetiva num indexado', () => {
      expect(
        rateLabel({
          rateMode: 'INDEXED',
          contractedRate: null,
          indexPercentage: '110.5000',
          indexType: 'CDI',
        }),
      ).toBe('110,5% do CDI');
    });
  });
});
