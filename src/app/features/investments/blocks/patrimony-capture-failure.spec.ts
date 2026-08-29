import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { backfillFailure, captureFailure } from './patrimony-capture-failure';

const erro = (status: number, message: string) =>
  new HttpErrorResponse({ status, error: { message } });

const JA_CAPTURADO =
  'O snapshot MARKET de 2026-07 já foi capturado e é imutável: o preço daquele ' +
  'fechamento não é reproduzível, e regravar com o preço de hoje trocaria o histórico ' +
  'por uma foto de agora.';
const MES_ANTIGO =
  'Snapshot MARKET só pode ser gravado para 2026-07, o mês que acabou de fechar — ' +
  'foi pedido 2026-03.';
const SEM_BACKFILL =
  'Não existe backfill de MARKET, e não é limitação temporária: o sistema só conhece ' +
  'o preço de HOJE, e usá-lo para meses passados inventaria histórico.';

/**
 * AS TRÊS RECUSAS TÊM SAÍDAS DIFERENTES, e é por isso que não podem virar
 * um "não foi possível gravar o mês":
 *
 * - já capturado: apagar a linha (não há tela; nada a oferecer);
 * - mês antigo: trocar o mês;
 * - backfill recusado: usar a base de custo.
 */
describe('captureFailure / backfillFailure', () => {
  it('409 é "já capturado", e oferece DESCARTAR — não regravar', () => {
    const failure = captureFailure(
      new HttpErrorResponse({ status: 409, error: { message: 'já capturado' } }),
      'MARKET',
    );

    expect(failure.kind).toBe('already-captured');
    // Regravar segue sendo o que a API recusa, e por uma razão que não muda
    // tentando: poria a foto de hoje no lugar do histórico. O que a tela
    // oferece é a OUTRA operação — descartar o ponto, que é ato deliberado.
    // Antes de a remoção existir na API, esta recusa não tinha o que
    // oferecer, e o `none` daqui era a ausência de tela, não uma decisão.
    expect(failure.action).toBe('remove-point');
  });

  it('400 de mês antigo manda TROCAR O MÊS', () => {
    const failure = captureFailure(erro(400, MES_ANTIGO), 'MARKET');

    expect(failure.kind).toBe('old-month');
    expect(failure.action).toBe('change-month');
  });

  it('backfill recusado manda usar a série a CUSTO', () => {
    const failure = backfillFailure(erro(400, SEM_BACKFILL));

    expect(failure.kind).toBe('backfill-refused');
    expect(failure.action).toBe('use-cost');
  });

  it('a frase é a DA API nos três — a tela não reescreve a regra', () => {
    // Reescrever aqui duplicaria a regra em dois lugares, e as duas cópias
    // divergiriam na primeira mudança. A API já nomeia o mês possível.
    expect(captureFailure(erro(409, JA_CAPTURADO), 'MARKET').message).toBe(JA_CAPTURADO);
    expect(captureFailure(erro(400, MES_ANTIGO), 'MARKET').message).toBe(MES_ANTIGO);
    expect(backfillFailure(erro(400, SEM_BACKFILL)).message).toBe(SEM_BACKFILL);
  });

  it('TESTE PELO NEGATIVO: as três recusas NÃO caem no mesmo balde', () => {
    const kinds = new Set([
      captureFailure(erro(409, JA_CAPTURADO), 'MARKET').kind,
      captureFailure(erro(400, MES_ANTIGO), 'MARKET').kind,
      backfillFailure(erro(400, SEM_BACKFILL)).kind,
    ]);

    expect(kinds.size).toBe(3);
    expect(kinds.has('unknown')).toBe(false);
  });

  it('erro sem mensagem não vira "undefined" na tela', () => {
    const failure = captureFailure(new HttpErrorResponse({ status: 500 }), 'COST');

    expect(failure.message).toBe('Não foi possível gravar o mês.');
    expect(failure.kind).toBe('unknown');
  });

  it('erro 400 que NÃO é do backfill de MARKET não vira "use-cost"', () => {
    const failure = backfillFailure(erro(400, 'Qualquer outra recusa'));

    expect(failure.kind).toBe('unknown');
    expect(failure.action).toBe('none');
  });
});
