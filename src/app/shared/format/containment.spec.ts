import { describe, expect, it } from 'vitest';

import { contencao } from './containment';

describe('contencao', () => {
  it('a fatura dentro da dívida: proporção e rótulo', () => {
    expect(contencao('500.00', '12000.00')).toEqual({ percent: 4.16, label: '4%' });
    expect(contencao('9600.00', '12000.00')).toEqual({ percent: 80, label: '80%' });
  });

  it('parte igual ao todo: contenção de 100%, que é verdade', () => {
    expect(contencao('455.00', '455.00')).toEqual({ percent: 100, label: '100%' });
  });

  /**
   * O CASO QUE NÃO PODE SER DESENHADO.
   *
   * Acontece de verdade na tela de faturas: a dívida deixa de fora as compras
   * anteriores à entrada do cartão, e a fatura conta todas. A tela já diz isso
   * em texto; um traço de contenção ali seria número mentindo com aparência de
   * rigor.
   */
  it('parte MAIOR que o todo: não há contenção, e não se desenha nada', () => {
    expect(contencao('600.00', '455.00')).toBeNull();
  });

  it('todo zero: não há do que ser parte', () => {
    expect(contencao('455.00', '0.00')).toBeNull();
  });

  it('negativo não tem contenção', () => {
    expect(contencao('-100.00', '500.00')).toBeNull();
    expect(contencao('100.00', '-500.00')).toBeNull();
  });

  it('abaixo de 1% ganha uma casa: arredondar daria "0%", que lê como nada', () => {
    expect(contencao('50.00', '12000.00')?.label).toBe('0,4%');
  });

  /**
   * TESTE PELO NEGATIVO DA REGRA MAIS FIRME DO PROJETO.
   *
   * Acima de 2^53 o `Number` perde dígitos em silêncio. Com `BigInt`, a razão
   * continua exata — e é assim que se prova que o dinheiro não passou por
   * ponto flutuante em nenhum ponto do caminho.
   */
  it('valor acima de 2^53 não perde precisão', () => {
    expect(contencao('45035996273704.96', '90071992547409.92')).toEqual({
      percent: 50,
      label: '50%',
    });
  });

  it('texto que não é decimal não vira contenção', () => {
    expect(contencao('', '100.00')).toBeNull();
    expect(contencao('abc', '100.00')).toBeNull();
  });
});
