import { describe, expect, it } from 'vitest';
import { Position } from '../../../core/models/portfolio.models';
import { FixedIncomeApplication } from '../../../core/models/fixed-income.models';
import { WalletAssignment } from '../../../core/models/wallet.models';
import { applicationsOf, countsOf, isZeroed, itemsOf } from './wallet-content';

function assignment(assetId: string, custodianId: string, walletId: string): WalletAssignment {
  return { id: `${assetId}-${custodianId}`, assetId, custodianId, walletId };
}

function position(assetId: string, custodianId: string, quantity: string): Position {
  return {
    quantity,
    avgPrice: '38.05000000',
    totalCost: '3805.00',
    asset: { id: assetId, ticker: 'PETR4', name: 'Petrobras PN', class: 'ACAO', currency: 'BRL' },
    custodian: { id: custodianId, name: 'Corretora A' },
  };
}

function application(walletId: string, status: 'ATIVA' | 'RESGATADA'): FixedIncomeApplication {
  return {
    id: `app-${walletId}-${status}`,
    custodianId: 'cus-1',
    walletId,
    paperType: 'CDB',
    indexType: 'CDI',
    contractedRate: '13.2000',
    principal: '10000.00',
    applicationDate: '2026-01-05',
    status,
    redemptionDate: null,
    grossRedemptionValue: null,
    iofWithheld: null,
    irWithheld: null,
    netRedemptionValue: null,
  };
}

describe('wallet-content', () => {
  const assignments = [
    assignment('petr', 'cor-a', 'w1'),
    assignment('petr', 'cor-b', 'w2'),
    assignment('btc', 'cor-a', 'w1'),
  ];

  it('cruza atribuição e posição pelo par ativo+custodiante', () => {
    const positions = [
      position('petr', 'cor-a', '100.00000000'),
      position('btc', 'cor-a', '0.05000000'),
    ];
    const items = itemsOf('w1', assignments, positions);

    expect(items).toHaveLength(2);
    expect(items[0].position?.quantity).toBe('100.00000000');
  });

  it('trata o mesmo ativo em duas corretoras como posições independentes', () => {
    // PETR4 está na Corretora A e na Corretora B: duas posições distintas, cada
    // uma numa carteira diferente.
    const positions = [
      position('petr', 'cor-a', '100.00000000'),
      position('petr', 'cor-b', '50.00000000'),
    ];

    const petrInW1 = itemsOf('w1', assignments, positions).filter(
      (item) => item.assignment.assetId === 'petr',
    );
    const inW2 = itemsOf('w2', assignments, positions);

    expect(petrInW1).toHaveLength(1);
    expect(petrInW1[0].position?.quantity).toBe('100.00000000');
    expect(inW2).toHaveLength(1);
    expect(inW2[0].position?.quantity).toBe('50.00000000');
  });

  it('mantém a linha quando a posição não está na listagem, em vez de escondê-la', () => {
    const items = itemsOf('w1', assignments, []);

    expect(items).toHaveLength(2);
    expect(items[0].position).toBeNull();
  });

  it('conta a posição zerada, que é o que ainda impede excluir a carteira', () => {
    // Vendida por inteiro: some da listagem padrão, mas a atribuição sobrevive
    // e a API recusa a exclusão com 409 (verificado na produção).
    const counts = countsOf('w1', assignments, []);
    expect(counts.positions).toBe(2);
    expect(counts.total).toBe(2);
  });

  it('conta apenas aplicações de renda fixa ativas', () => {
    const applications = [application('w1', 'ATIVA'), application('w1', 'RESGATADA')];

    expect(applicationsOf('w1', applications)).toHaveLength(1);
    expect(countsOf('w1', [], applications)).toEqual({
      positions: 0,
      applications: 1,
      total: 1,
    });
  });

  it('reconhece posição zerada sem converter quantidade para número', () => {
    expect(isZeroed(position('petr', 'cor-a', '0.00000000'))).toBe(true);
    expect(isZeroed(position('petr', 'cor-a', '0.00000001'))).toBe(false);
    expect(isZeroed(position('petr', 'cor-a', '100.00000000'))).toBe(false);
    expect(isZeroed(null)).toBe(false);
  });
});
