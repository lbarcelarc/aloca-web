import { HttpErrorResponse } from '@angular/common/http';
import { PatrimonyBasis } from '../../../core/models/patrimony.models';

/**
 * As TRÊS recusas de gravar um snapshot MARKET, cada uma com a saída dela.
 *
 * ---
 * POR QUE NÃO UM "NÃO FOI POSSÍVEL GRAVAR O MÊS"
 *
 * As três situações têm saídas DIFERENTES, e a mensagem genérica esconde
 * qual:
 *
 * - **409, já capturado**: o mês está gravado e é imutável — o preço
 *   daquele fechamento não é reproduzível, e regravar poria a foto de hoje
 *   no lugar do histórico. A saída é REMOVER o ponto e capturar de novo, e
 *   desde 29/08/2026 ela tem tela: a API ganhou a remoção do ponto, que era
 *   a ação que a mensagem de erro mandava fazer e não existia em lugar
 *   nenhum. Enquanto não existia, esta recusa não tinha o que oferecer.
 * - **400, mês antigo**: só o mês recém-fechado aceita MARKET, porque o
 *   preço disponível é o de hoje. A saída é trocar o mês.
 * - **backfill recusado**: não é limitação temporária. A saída é usar
 *   COST, que é reconstruível.
 *
 * ---
 * A FRASE É A DA API, A AÇÃO É DAQUI
 *
 * A API já nomeia o mês possível e explica a razão; reescrever aqui
 * duplicaria a regra em dois lugares e as duas cópias divergiriam na
 * primeira mudança. O que a tela acrescenta é o BOTÃO certo — que a API
 * não tem como saber.
 */
export interface CaptureFailure {
  /** Texto vindo da API. Vazio só se a API não mandar mensagem. */
  message: string;
  /** O que oferecer: trocar o mês, usar a base de custo, remover o ponto, ou nada. */
  action: 'change-month' | 'use-cost' | 'remove-point' | 'none';
  kind: 'already-captured' | 'old-month' | 'backfill-refused' | 'unknown';
}

/** Extrai a mensagem da API sem inventar texto quando ela não vier. */
function apiMessage(error: HttpErrorResponse): string {
  const body = error.error as { message?: string | string[] } | null;
  const message = body?.message;
  if (Array.isArray(message)) return message.join(' ');
  return typeof message === 'string' ? message : '';
}

export function captureFailure(error: HttpErrorResponse, basis: PatrimonyBasis): CaptureFailure {
  const message = apiMessage(error);

  if (error.status === 409) {
    return {
      message: message || 'Este mês já foi capturado a mercado e não pode ser regravado.',
      // Regravar segue sendo o que a API recusa — e está certo, porque
      // regravar poria a foto de hoje no lugar do histórico. O que a tela
      // oferece é a OUTRA operação: descartar o ponto e capturar de novo,
      // que é ato deliberado e não uma regravação disfarçada.
      action: 'remove-point',
      kind: 'already-captured',
    };
  }

  // A distinção entre "mês antigo" e "mês em aberto" é da API, e as duas
  // vêm em 400. O texto delas é diferente e específico, então ele é o que
  // a tela mostra — o que muda aqui é só a ação oferecida.
  if (error.status === 400) {
    return {
      message: message || 'Não foi possível gravar este mês.',
      action: 'change-month',
      kind: basis === 'MARKET' ? 'old-month' : 'unknown',
    };
  }

  return {
    message: message || 'Não foi possível gravar o mês.',
    action: 'none',
    kind: 'unknown',
  };
}

export function backfillFailure(error: HttpErrorResponse): CaptureFailure {
  const message = apiMessage(error);

  if (error.status === 400 && /backfill de MARKET/i.test(message)) {
    return {
      message,
      // A saída é a série de custo, que é reconstruível do ledger.
      action: 'use-cost',
      kind: 'backfill-refused',
    };
  }

  return {
    message: message || 'Não foi possível reconstruir a série.',
    action: 'none',
    kind: 'unknown',
  };
}
