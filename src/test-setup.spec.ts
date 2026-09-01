/**
 * A GUARDA DO RELÓGIO FIXO.
 *
 * O congelamento vive em `angular.json` (`test.options.setupFiles`), que é
 * configuração — e configuração some sem deixar rastro em código. Sem este
 * arquivo, apagar aquela linha devolveria a suíte dependente do calendário e
 * ninguém saberia até um teste amanhecer vermelho num primeiro dia de mês.
 *
 * É o mesmo raciocínio dos controles negativos das varreduras de `.scss`: o
 * que garante uma propriedade não é ela estar escrita, é haver um teste que
 * cai quando ela sai.
 */
import { describe, it, expect } from 'vitest';
import { AGORA_DO_TESTE } from './test-setup';
import { currentMonth } from './app/shared/format/month';

describe('o relógio da suíte', () => {
  it('está congelado — senão o resultado do teste depende do dia em que ele roda', () => {
    /**
     * A asserção é sobre o DIA, não sobre o milissegundo, e a diferença é
     * `shouldAdvanceTime: true`: o relógio PARTE do ponto congelado e anda com
     * o tempo real dali em diante. Medido, a deriva foi de 80ms numa rodada.
     *
     * Andar é o comportamento desejado — código que mede duração
     * (`performance.now()`, um timeout que compara instantes) continua
     * funcionando. Travar o milissegundo tornaria este teste flocado por
     * construção, que é o oposto do que ele existe para garantir.
     */
    const deriva = new Date().getTime() - AGORA_DO_TESTE.getTime();
    expect(deriva).toBeGreaterThanOrEqual(0);
    expect(deriva).toBeLessThan(60_000);
  });

  it('congela num mês estável: nem virada de mês, nem fuso puxando para o dia anterior', () => {
    // 15 de agosto ao meio-dia local. `new Date('2026-08-15')` seria meia-noite
    // UTC, que em UTC-3 vira 14/08 — e um spec que escreve "15" falharia por
    // fuso, que é a mesma classe de defeito com outra roupa.
    expect(currentMonth()).toBe('2026-08');
    expect(new Date().getDate()).toBe(15);
    expect(new Date().getHours()).toBe(12);
    expect(new Date().getFullYear()).toBe(2026);
  });

  it('só Date é falso: os temporizadores continuam reais, senão o Angular pendura', async () => {
    const antes = performance.now();
    await new Promise((r) => setTimeout(r, 5));
    expect(performance.now() - antes).toBeGreaterThan(0);
  });
});
