import { describe, expect, it } from 'vitest';
import { Asset } from '../../../core/models/portfolio.models';
import { AllocationTarget } from '../../../core/models/rebalance.models';
import {
  allocatedPercentage,
  availableAssets,
  availableClasses,
  formatPercentage,
  freePercentage,
  groupByClass,
} from './allocation';

const petr: Asset = {
  id: 'petr',
  ticker: 'PETR4',
  name: 'Petrobras PN',
  class: 'ACAO',
  currency: 'BRL',
};
const vale: Asset = {
  id: 'vale',
  ticker: 'VALE3',
  name: 'Vale ON',
  class: 'ACAO',
  currency: 'BRL',
};
const btc: Asset = { id: 'btc', ticker: 'BTC', name: 'Bitcoin', class: 'CRIPTO', currency: 'BRL' };

function classTarget(assetClass: Asset['class'], percentage: string): AllocationTarget {
  return { id: `c-${assetClass}`, assetId: null, assetClass, targetPercentage: percentage };
}

function assetTarget(assetId: string, percentage: string): AllocationTarget {
  return { id: `a-${assetId}`, assetId, assetClass: null, targetPercentage: percentage };
}

describe('allocation', () => {
  it('aninha a meta de ativo sob a classe dele', () => {
    const groups = groupByClass(
      [classTarget('ACAO', '30.00'), assetTarget('petr', '15.00')],
      [petr, vale],
    );

    expect(groups).toHaveLength(1);
    expect(groups[0].assetClass).toBe('ACAO');
    expect(groups[0].classTarget?.targetPercentage).toBe('30.00');
    expect(groups[0].assetTargets).toHaveLength(1);
    expect(groups[0].assetTargets[0].asset?.ticker).toBe('PETR4');
  });

  it('mostra meta de ativo mesmo sem meta de classe', () => {
    const groups = groupByClass([assetTarget('btc', '20.00')], [btc]);

    expect(groups[0].assetClass).toBe('CRIPTO');
    expect(groups[0].classTarget).toBeNull();
    expect(groups[0].assetTargets[0].asset?.ticker).toBe('BTC');
  });

  it('não some com a meta quando o ativo não está no cadastro carregado', () => {
    // Meta invisível seria pior que meta sem nome.
    const groups = groupByClass([assetTarget('desconhecido', '10.00')], []);

    expect(groups[0].assetTargets).toHaveLength(1);
    expect(groups[0].assetTargets[0].asset).toBeUndefined();
  });

  it('soma os percentuais e diz quanto ainda cabe', () => {
    const targets = [
      classTarget('ACAO', '30.00'),
      assetTarget('petr', '15.00'),
      classTarget('CRIPTO', '20.00'),
    ];

    expect(allocatedPercentage(targets)).toBe(65);
    expect(freePercentage(targets)).toBe(35);
  });

  it('não devolve espaço negativo se a soma bater 100', () => {
    expect(freePercentage([classTarget('ACAO', '100.00')])).toBe(0);
  });

  it('formata percentual aparando zeros', () => {
    expect(formatPercentage('30.00')).toBe('30%');
    expect(formatPercentage('15.50')).toBe('15,5%');
    expect(formatPercentage(65)).toBe('65%');
    expect(formatPercentage(null)).toBe('—');
  });

  it('não oferece alvo já usado — a API responde 500 em meta duplicada', () => {
    const targets = [classTarget('ACAO', '30.00'), assetTarget('petr', '15.00')];

    expect(availableClasses(targets)).not.toContain('ACAO');
    expect(availableClasses(targets)).toContain('CRIPTO');
    expect(availableAssets(targets, [petr, vale]).map((a) => a.ticker)).toEqual(['VALE3']);
  });
});
