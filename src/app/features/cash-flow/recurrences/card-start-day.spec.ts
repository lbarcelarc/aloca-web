import { describe, expect, it } from 'vitest';
import { CARD_MAX_START_DAY, cardStartDayRefusal, isCardStartDayInvalid } from './card-start-day';

describe('colisão de fatura no cartão', () => {
  /**
   * ⚠️ OS CASOS SAEM DA CONSTANTE, e nenhum teste escreve `28`.
   *
   * O limite é o mesmo que a API aplica, e ele pode mudar lá. Um teste com o
   * número escrito fixaria o valor em vez do critério — e recalibrar
   * derrubaria testes que não têm nada a dizer sobre a mudança.
   */
  const dia = (d: number) => `2026-09-${String(d).padStart(2, '0')}`;

  it('aceita o último dia permitido e recusa o primeiro proibido', () => {
    expect(isCardStartDayInvalid(dia(CARD_MAX_START_DAY))).toBe(false);
    expect(isCardStartDayInvalid(dia(CARD_MAX_START_DAY + 1))).toBe(true);
  });

  it('data ilegível ou ausente NÃO é recusa', () => {
    // Recusar o vazio faria o erro aparecer antes de a pessoa escolher
    // qualquer coisa — o campo obrigatório já cobre esse caso, com a frase
    // certa.
    expect(isCardStartDayInvalid('')).toBe(false);
    expect(isCardStartDayInvalid(null)).toBe(false);
    expect(isCardStartDayInvalid('setembro')).toBe(false);
  });

  /**
   * A FRASE CARREGA A RAZÃO. "Escolha um dia até 28" sem o porquê vira regra
   * arbitrária, e regra arbitrária é a que se tenta contornar.
   */
  it('a recusa diz o limite E o motivo', () => {
    const frase = cardStartDayRefusal();

    expect(frase).toContain(String(CARD_MAX_START_DAY));
    expect(frase).toContain('fevereiro');
    expect(frase).toContain('mesma fatura');
  });
});
