import { describe, expect, it } from 'vitest';
import { gainStateOf } from './gain-state';
import type { SnapshotMonthlyGain } from '../../core/models/patrimony.models';

/**
 * A CLASSIFICAÇÃO É COMPARTILHADA POR DUAS TELAS, e é por isso que ela tem
 * spec próprio: a série mostra o ganho mês a mês e o card do patrimônio total
 * mostra o do último mês. Duas classificações do mesmo dado divergiriam na
 * primeira mudança, e a que fica errada é sempre a que ninguém está olhando.
 */
const gain = (over: Partial<SnapshotMonthlyGain> = {}): SnapshotMonthlyGain => ({
  previousMonth: '2026-07-01',
  startValue: '10000.00',
  endValue: '11500.00',
  netFlow: '1000.00',
  value: '500.00',
  refusedBecause: null,
  percent: '5.00',
  percentRefusedBecause: null,
  benchmark: null,
  doesNotAnswer: 'O ganho NÃO inclui dividendos e JCP.',
  ...over,
});

describe('gainStateOf', () => {
  it('ganho com taxa é `value`', () => {
    expect(gainStateOf(gain())).toBe('value');
  });

  it('SEM MÊS ANTERIOR é `absent`, não recusa', () => {
    // Estado normal de toda série que começa: não tem conserto, e uma marca
    // de atenção sobre ele mentiria sobre o mês.
    expect(gainStateOf(gain({ previousMonth: null, value: null, percent: null }))).toBe('absent');
  });

  it('ganho nulo COM mês anterior é `refused`', () => {
    expect(
      gainStateOf(
        gain({
          value: null,
          percent: null,
          refusedBecause: 'A composição mudou entre os dois pontos.',
        }),
      ),
    ).toBe('refused');
  });

  it('sem ganho nenhum é `absent`', () => {
    expect(gainStateOf(null)).toBe('absent');
    expect(gainStateOf(undefined)).toBe('absent');
  });

  /**
   * O QUARTO ESTADO — o que se erra.
   */
  describe('ganho verdadeiro, taxa não apurável', () => {
    const semTaxa = gain({
      percent: null,
      percentRefusedBecause:
        'Não dá para calcular a rentabilidade deste mês: o valor de início vale 0,00 e a razão não existe.',
    });

    it('é `value-sem-taxa`, e NÃO `refused`', () => {
      // Tratá-lo como recusa poria alerta sobre um ponto que TEM número — e
      // o `refusedBecause` que a tela mostraria ali é nulo.
      expect(gainStateOf(semTaxa)).toBe('value-sem-taxa');
    });

    it('TESTE PELO NEGATIVO: continua tendo valor em reais', () => {
      expect(semTaxa.value).toBe('500.00');
      expect(semTaxa.refusedBecause).toBeNull();
    });

    it('e o ganho RECUSADO não carrega razão de taxa — a frase não se duplica', () => {
      // A API deixa `percentRefusedBecause` nulo quando quem explica é
      // `refusedBecause`. Se a tela lesse os dois campos sem essa regra, a
      // recusa apareceria duas vezes.
      const recusado = gain({
        value: null,
        percent: null,
        refusedBecause: 'O mês anterior falta na série.',
        percentRefusedBecause: null,
      });
      expect(gainStateOf(recusado)).toBe('refused');
      expect(recusado.percentRefusedBecause).toBeNull();
    });

    it('taxa nula SEM razão escrita também não vira `value` — a frase sairia partida', () => {
      // Violação de contrato, e a ordem do discriminador é a que não quebra a
      // tela: em `value` o template escreveria "rentabilidade de %".
      expect(gainStateOf(gain({ percent: null, percentRefusedBecause: null }))).toBe(
        'value-sem-taxa',
      );
    });
  });
});
