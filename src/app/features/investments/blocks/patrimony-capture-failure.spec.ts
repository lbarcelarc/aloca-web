import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { backfillFailure, captureFailure } from './patrimony-capture-failure';

const erro = (status: number, message: string) =>
  new HttpErrorResponse({ status, error: { message } });

/** A mensagem que a API manda hoje: nomeia ticker, data e razão. */
const EVENTO_FALTANDO =
  'A série a mercado não foi gravada: 2 evento(s) corporativo(s) que a bolsa ' +
  'registrou não estão lançados na sua carteira — WEGE3 em 2021-04-28 (1:2); ' +
  'ASAI3 em 2021-08-12 (1:5). Cada ponto da série é a soma de todos os papéis, ' +
  'então um papel defasado erraria TODOS os pontos, e não só a linha dele.';

const MES_EM_ABERTO =
  'O mês 2026-08 ainda não fechou. Snapshot de mês em aberto mudaria a cada ' +
  'operação nova, e a série existe justamente para ter pontos estáveis.';

/**
 * AS RECUSAS QUE A API DEIXOU DE EMITIR, e por que isto não podia ficar
 * como estava.
 *
 * Este arquivo classificava três recusas que sumiram em 30/08/2026: o 409
 * de "já capturado", o 400 de "mês antigo" e o 400 de "não existe backfill
 * de MARKET" — as três existiam porque a série a mercado só era capturável.
 *
 * O risco não era o `kind` cair em `unknown`. Era o 409 continuar sendo
 * lido como "já capturado" e a tela oferecer DESCARTAR O PONTO para uma
 * recusa que agora significa evento corporativo faltando. Botão errado para
 * o problema errado é pior que botão nenhum, porque parece resolver.
 */
describe('captureFailure / backfillFailure', () => {
  it('409 é EVENTO CORPORATIVO FALTANDO — não "já capturado"', () => {
    const failure = backfillFailure(erro(409, EVENTO_FALTANDO));

    expect(failure.kind).toBe('corporate-event-missing');
    expect(failure.action).toBe('register-events');
  });

  it('TESTE PELO NEGATIVO: o 409 não oferece mais descartar o ponto', () => {
    // Descartar era a saída do 409 antigo. Oferecê-lo aqui mandaria apagar
    // um ponto para resolver um ledger defasado — que não resolve.
    const acoes = [
      captureFailure(erro(409, EVENTO_FALTANDO), 'MARKET').action,
      backfillFailure(erro(409, EVENTO_FALTANDO)).action,
    ];

    expect(acoes).not.toContain('remove-point');
    expect(acoes).not.toContain('use-cost');
  });

  it('a frase é a DA API, com ticker, data e razão — é o que torna a recusa acionável', () => {
    // Resumir aqui tiraria justamente o que o usuário precisa para agir, e
    // duplicaria a regra em dois lugares que divergiriam na primeira
    // mudança.
    expect(backfillFailure(erro(409, EVENTO_FALTANDO)).message).toBe(EVENTO_FALTANDO);
    expect(backfillFailure(erro(409, EVENTO_FALTANDO)).message).toContain('WEGE3 em 2021-04-28');
  });

  it('400 na captura é MÊS EM ABERTO, e a saída é trocar o mês', () => {
    const failure = captureFailure(erro(400, MES_EM_ABERTO), 'MARKET');

    expect(failure.kind).toBe('open-month');
    expect(failure.action).toBe('change-month');
  });

  it('400 no BACKFILL não vira "mês em aberto" — ele não manda mês nenhum', () => {
    const failure = backfillFailure(erro(400, 'Qualquer outra recusa'));

    expect(failure.kind).toBe('unknown');
    expect(failure.action).toBe('none');
  });

  it('erro sem mensagem não vira "undefined" na tela', () => {
    expect(captureFailure(new HttpErrorResponse({ status: 500 }), 'COST').message).toBe(
      'Não foi possível gravar o mês.',
    );
    expect(backfillFailure(new HttpErrorResponse({ status: 500 })).message).toBe(
      'Não foi possível reconstruir a série.',
    );
  });

  it('409 sem mensagem ainda diz do que se trata, sem inventar o evento', () => {
    // A API sempre manda a lista; se um dia não mandar, a tela não pode
    // ficar muda nem inventar ticker nenhum.
    const failure = backfillFailure(new HttpErrorResponse({ status: 409 }));

    expect(failure.kind).toBe('corporate-event-missing');
    expect(failure.message).toContain('evento corporativo');
  });
});
