import { describe, expect, it } from 'vitest';
import { nameSimilarity, suggestCustodian } from './name-similarity';

const custodians = [
  { id: 1, name: 'XP' },
  { id: 2, name: 'Rico' },
  { id: 3, name: 'Clear Corretora' },
];

describe('semelhança de nome de corretora', () => {
  it('sugere a XP para a grafia longa da B3', () => {
    // O caso real: cadastro curto do usuário contra o nome societário longo.
    expect(suggestCustodian('XP INVESTIMENTOS CCTVM S/A', custodians)?.id).toBe(1);
    expect(suggestCustodian('XP INVESTIMENTOS CORRETORA DE CAMBIO', custodians)?.id).toBe(1);
  });

  it('não sugere nada quando ninguém se parece', () => {
    expect(suggestCustodian('BTG PACTUAL', custodians)).toBeNull();
  });

  it('ignora sufixo societário, que não distingue corretora', () => {
    expect(nameSimilarity('Rico Investimentos', 'Rico')).toBeGreaterThanOrEqual(0.6);
  });

  it('não confunde corretoras diferentes com o mesmo sufixo', () => {
    // "Corretora" sozinha não pode aproximar Clear de Rico.
    expect(nameSimilarity('Rico Corretora', 'Clear Corretora')).toBe(0);
  });
});
