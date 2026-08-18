import { describe, expect, it } from 'vitest';
import { Goal } from '../../../core/models/goal.models';
import {
  barWidth,
  formatPercentage,
  goalDate,
  showsMonthlyContribution,
  sourceLabel,
} from './goal-progress';

function goal(
  overrides: Partial<Goal['progress']> = {},
  status: Goal['status'] = 'EM_ANDAMENTO',
): Goal {
  return {
    id: 'goal-1',
    name: 'Aposentadoria',
    targetAmount: '60000.00',
    targetDate: '2027-12-31',
    source: {
      type: 'PATRIMONIO_TOTAL',
      assetClass: null,
      custodianId: null,
      custodianName: null,
      walletId: null,
      walletName: null,
    },
    status,
    achievedAt: null,
    progress: {
      currentAmount: '3805.00',
      remainingAmount: '56195.00',
      percentage: '6.34',
      monthsRemaining: 16,
      requiredMonthlyContribution: '3512.19',
      overdue: false,
      ...overrides,
    },
  };
}

describe('goal-progress', () => {
  it('usa a porcentagem que a API já devolveu como largura da barra', () => {
    expect(barWidth('6.34')).toBeCloseTo(6.34, 2);
    expect(barWidth('100.00')).toBe(100);
    expect(barWidth('0.00')).toBe(0);
  });

  it('não quebra com porcentagem ausente ou ilegível', () => {
    expect(barWidth(null)).toBe(0);
    expect(barWidth('abc')).toBe(0);
  });

  it('formata a porcentagem em pt-BR', () => {
    expect(formatPercentage('6.34')).toBe('6,34%');
    expect(formatPercentage('100.00')).toBe('100%');
    expect(formatPercentage(null)).toBe('—');
  });

  it('descreve a fonte usando os nomes que a API resolve', () => {
    expect(sourceLabel(goal().source)).toBe('Patrimônio total');
    expect(
      sourceLabel({
        type: 'CARTEIRA',
        assetClass: null,
        custodianId: null,
        custodianName: null,
        walletId: 'w1',
        walletName: 'Reserva de emergência',
      }),
    ).toBe('Carteira Reserva de emergência');
    expect(
      sourceLabel({
        type: 'CUSTODIANTE',
        assetClass: null,
        custodianId: 'c1',
        custodianName: 'XP',
        walletId: null,
        walletName: null,
      }),
    ).toBe('Custodiante XP');
    expect(
      sourceLabel({
        type: 'CLASSE_ATIVO',
        assetClass: 'RENDA_FIXA',
        custodianId: null,
        custodianName: null,
        walletId: null,
        walletName: null,
      }),
    ).toBe('Renda fixa');
  });

  it('mostra o aporte mensal enquanto há prazo pela frente', () => {
    expect(showsMonthlyContribution(goal())).toBe(true);
  });

  it('esconde o aporte quando o prazo venceu', () => {
    // A API devolve requiredMonthlyContribution igual ao faltante inteiro
    // quando monthsRemaining é 0 — chamar isso de "por mês" seria mentira.
    const vencida = goal({
      overdue: true,
      monthsRemaining: 0,
      requiredMonthlyContribution: '96194.00',
    });
    expect(showsMonthlyContribution(vencida)).toBe(false);
  });

  it('esconde o aporte em meta sem prazo e em meta atingida', () => {
    const semPrazo = goal({ monthsRemaining: null, requiredMonthlyContribution: null });
    expect(showsMonthlyContribution(semPrazo)).toBe(false);

    const atingida = goal(
      { percentage: '100.00', remainingAmount: '0.00', requiredMonthlyContribution: null },
      'ATINGIDA',
    );
    expect(showsMonthlyContribution(atingida)).toBe(false);
  });

  it('formata data sem reinterpretar fuso', () => {
    expect(goalDate('2027-12-31')).toBe('31/12/2027');
    expect(goalDate('2026-08-18T23:32:18.324Z')).toBe('18/08/2026');
    expect(goalDate(null)).toBe('—');
  });
});
