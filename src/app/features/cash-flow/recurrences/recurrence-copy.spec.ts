import { describe, expect, it } from 'vitest';
import { RecurrenceRule } from '../../../core/models/recurrence.models';
import { cadenceLabel, endLabel, horizonLabel } from './recurrence-copy';

describe('as frases da tela de recorrentes', () => {
  it('o passo vira palavra, não número de meses', () => {
    expect(cadenceLabel(1)).toBe('Todo mês');
    expect(cadenceLabel(12)).toBe('Todo ano');
  });

  it('passo que a API ainda não emite não vira célula vazia', () => {
    expect(cadenceLabel(3)).toContain('3 meses');
  });

  /**
   * As três formas de fim são exibidas COMO FORAM DEFINIDAS. "12 vezes" e
   * "até dezembro" são intenções diferentes, e converter uma na outra na
   * exibição desfaria a distinção que a API preserva de propósito.
   */
  it('mostra a forma de fim que o dono escolheu, sem converter uma na outra', () => {
    expect(endLabel({ endDate: '2027-03-31', maxOccurrences: null })).toBe('Até março de 2027');
    expect(endLabel({ endDate: null, maxOccurrences: 12 })).toBe('12 vezes');
    expect(endLabel({ endDate: null, maxOccurrences: 1 })).toBe('Uma vez só');
    expect(endLabel({ endDate: null, maxOccurrences: null })).toBe('Sem data para acabar');
  });

  /**
   * ⚠️ A FRASE DO HORIZONTE PRECISA DIZER QUE A SÉRIE CONTINUA.
   *
   * Sem isso, quem abrir Lançamentos de daqui a dois anos e não achar o
   * aluguel conclui que a regra acabou — quando ela só ainda não chegou lá.
   */
  it('diz até onde os lançamentos existem E que os próximos vêm depois', () => {
    const frase = horizonLabel({
      horizon: { materializedThrough: '2027-09-01' },
    } as RecurrenceRule);

    expect(frase).toContain('setembro de 2027');
    expect(frase).toContain('conforme o tempo passa');
  });

  it('regra que ainda não gerou não mente sobre ter gerado', () => {
    const frase = horizonLabel({ horizon: { materializedThrough: null } } as RecurrenceRule);

    expect(frase).toContain('ainda não');
  });

  /**
   * ⚠️ O NÚMERO DE MESES NÃO É ESCRITO PELA TELA — ele é provisório na API,
   * com o critério declarado lá. Se aparecesse aqui, recalibrar o horizonte
   * exigiria deploy do front para a frase deixar de mentir.
   */
  it('a frase não escreve o tamanho do horizonte', () => {
    const frase = horizonLabel({
      horizon: { materializedThrough: '2027-09-01', months: 12 },
    } as RecurrenceRule);

    expect(frase).not.toContain('12');
  });
});
