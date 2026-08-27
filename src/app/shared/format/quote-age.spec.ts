import { describe, expect, it } from 'vitest';
import { quoteAgeLabel } from './quote-age';

/** Sexta 18h, segunda 9h — o caso que a regra existe para acertar. */
const SEXTA = '2026-08-21T21:00:00.000Z'; // 18h em BRT
const SEGUNDA = new Date('2026-08-24T12:00:00.000Z');

describe('quoteAgeLabel', () => {
  it('SEMPRE carrega a data, mesmo quando é de hoje', () => {
    // Não é preciosismo: "hoje às 17:05" numa aba deixada aberta vira
    // mentira na virada do dia, e a data é o que não envelhece com a
    // página. "atualizado agora" seria pior ainda — frescor inventado.
    const hoje = quoteAgeLabel('2026-08-24T12:00:00.000Z', SEGUNDA);

    expect(hoje).toMatch(/hoje/);
    expect(hoje).toContain('24/08');
    expect(hoje).toMatch(/\d{2}:\d{2}/);
  });

  it('numa segunda de manhã, a cotação de sexta aparece com a data de sexta', () => {
    const label = quoteAgeLabel(SEXTA, SEGUNDA);

    expect(label).toContain('21/08');
    expect(label).not.toMatch(/hoje|ontem/);
  });

  it('conta dias de CALENDÁRIO, não períodos de 24h', () => {
    // Sexta 18h -> segunda 9h são 63 horas. Em 24h daria "2,6 dias" e
    // arredondaria para 3; no calendário são 3 datas atrás, e o que a
    // pessoa lê é o calendário.
    const domingo = quoteAgeLabel('2026-08-23T21:00:00.000Z', SEGUNDA);
    expect(domingo).toMatch(/ontem/);
  });

  it('data inválida vira string vazia, não "Invalid Date"', () => {
    expect(quoteAgeLabel('não é data')).toBe('');
  });
});
