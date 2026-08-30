import { HttpErrorResponse } from '@angular/common/http';
import { PatrimonyBasis } from '../../../core/models/patrimony.models';

/**
 * As recusas de gravar a série, cada uma com a saída dela.
 *
 * ---
 * O QUE MUDOU EM 30/08/2026, E POR QUE ISTO NÃO PODIA FICAR COMO ESTAVA
 *
 * Este arquivo classificava TRÊS recusas que a API não emite mais:
 *
 * - **409 "já capturado"**: MARKET era imutável porque o único preço
 *   acessível era o de hoje, e regravar poria a foto de agora no lugar do
 *   histórico. Com a série reconstruída do FECHAMENTO de cada mês,
 *   regravar virou o oposto disso — aplica o preço da própria data —, e
 *   capturar de novo responde 200 com `previousTotal`.
 * - **400 "mês antigo"**: existia pela mesma razão, e caiu junto.
 * - **400 "não existe backfill de MARKET"**: a recusa conceitual não
 *   existe mais. Este classificador casava a frase `/backfill de MARKET/`,
 *   e a frase sumiu da API.
 *
 * O perigo não era o `kind` virar `unknown`: era o 409 continuar sendo
 * classificado como "já capturado" e a tela oferecer "descartar o ponto"
 * para uma recusa que agora significa OUTRA coisa — evento corporativo
 * faltando. Botão errado para o problema errado é pior que botão nenhum,
 * porque parece resolver.
 *
 * ---
 * A RECUSA QUE EXISTE HOJE
 *
 * **409 com evento corporativo faltando.** A bolsa registrou um
 * desdobramento (ou grupamento) que o ledger não tem, e a série a mercado
 * inteira é recusada — não o papel. Cada ponto é a soma de todos os
 * papéis, então um papel defasado erraria TODOS os pontos, e uma série
 * completa e errada é pior que série ausente, porque desenha normalmente.
 *
 * A mensagem da API NOMEIA ticker, data e razão de cada evento, então a
 * saída é acionável: lançar os eventos em Operações e reconstruir. É a
 * frase dela que a tela mostra — reescrever aqui duplicaria a regra em
 * dois lugares, e as duas cópias divergiriam na primeira mudança.
 *
 * ---
 * `400` SOBROU, E COM UM SIGNIFICADO SÓ
 *
 * Mês ainda em aberto. Não é mais "mês antigo demais": é o oposto, mês que
 * ainda não fechou. A saída continua sendo trocar o mês.
 */
export interface CaptureFailure {
  /** Texto vindo da API. Vazio só se a API não mandar mensagem. */
  message: string;
  /** O que oferecer: trocar o mês, lançar os eventos que faltam, ou nada. */
  action: 'change-month' | 'register-events' | 'none';
  kind: 'corporate-event-missing' | 'open-month' | 'unknown';
}

/** Extrai a mensagem da API sem inventar texto quando ela não vier. */
function apiMessage(error: HttpErrorResponse): string {
  const body = error.error as { message?: string | string[] } | null;
  const message = body?.message;
  if (Array.isArray(message)) return message.join(' ');
  return typeof message === 'string' ? message : '';
}

/**
 * A classificação é por STATUS, não por texto — e essa é a lição que a
 * mudança de contrato deixou.
 *
 * O `/backfill de MARKET/` que existia aqui prendia a tela à redação da
 * API: bastou a regra mudar para o classificador passar a receber algo que
 * ele não reconhece. Status é contrato; frase é redação.
 */
function classify(
  error: HttpErrorResponse,
  fallback: string,
  /**
   * O 400 de mês em aberto só existe para quem MANDA um mês. O backfill não
   * manda: um 400 vindo dele é outra coisa, e chamá-lo de "mês em aberto"
   * ofereceria trocar um mês que não foi escolhido.
   */
  monthAware: boolean,
): CaptureFailure {
  const message = apiMessage(error);

  if (error.status === 409) {
    return {
      message:
        message ||
        'A série a mercado não foi gravada: há evento corporativo que a ' +
          'bolsa registrou e não está lançado na sua carteira.',
      action: 'register-events',
      kind: 'corporate-event-missing',
    };
  }

  if (error.status === 400 && monthAware) {
    return {
      message: message || 'Não foi possível gravar este mês.',
      action: 'change-month',
      kind: 'open-month',
    };
  }

  return { message: message || fallback, action: 'none', kind: 'unknown' };
}

export function captureFailure(error: HttpErrorResponse, _basis: PatrimonyBasis): CaptureFailure {
  return classify(error, 'Não foi possível gravar o mês.', true);
}

export function backfillFailure(error: HttpErrorResponse): CaptureFailure {
  return classify(error, 'Não foi possível reconstruir a série.', false);
}
