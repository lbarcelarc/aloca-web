import { HttpErrorResponse } from '@angular/common/http';

import { compareDecimalText } from '../../../shared/format/decimal-format';

/**
 * A API recusa venda acima da custódia com uma mensagem única, em texto:
 *
 *   "Venda de 150 excede a custódia disponível (100) nessa corretora/custodiante"
 *
 * Traduzimos para algo que diga o que o usuário precisa saber — quanto ele tem,
 * onde, e quanto tentou vender. Se o formato da mensagem mudar, cai na mensagem
 * original da API em vez de inventar texto.
 *
 * Nada disso é validação prévia: comparar quantidade digitada com custódia
 * seria cálculo no front, e a autoridade sobre custódia é a API.
 */
const CUSTODIA = /Venda de ([\d.,]+) excede a custódia disponível \(([\d.,]+)\)/i;

/**
 * "cota(s)" era pluralização defensiva — lê como mensagem de sistema numa
 * frase que já está difícil (o usuário acabou de ter uma venda recusada). A
 * quantidade vem como texto decimal e pode ser fracionária, então quem decide
 * é a comparação com 1, não `Number`.
 */
function cota(quantidade: string): string {
  return compareDecimalText(quantidade, '1') === 0 ? 'cota' : 'cotas';
}

export interface OperationErrorContext {
  ticker?: string;
  custodian?: string;
}

export function describeOperationError(
  error: unknown,
  context: OperationErrorContext = {},
): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'Não foi possível registrar a operação.';
  }

  if (error.status === 0) {
    return 'Não foi possível conectar. Verifique sua internet e tente novamente.';
  }

  const body = error.error as { message?: unknown } | null;
  const raw = Array.isArray(body?.message)
    ? body.message.filter((m): m is string => typeof m === 'string').join(' ')
    : typeof body?.message === 'string'
      ? body.message
      : '';

  const custodia = CUSTODIA.exec(raw);
  if (custodia) {
    const [, tentou, disponivel] = custodia;
    const ativo = context.ticker ? ` de ${context.ticker}` : '';
    const onde = context.custodian ? ` na ${context.custodian}` : ' nesse custodiante';
    return (
      `Você tem ${disponivel} ${cota(disponivel)}${ativo}${onde} e tentou vender ${tentou}. ` +
      'A custódia é contada por custodiante — cotas do mesmo ativo em outra ' +
      'corretora não entram nesta venda.'
    );
  }

  if (error.status === 404) {
    return 'Ativo ou custodiante não encontrado. Recarregue a página e tente de novo.';
  }

  return raw || 'Não foi possível registrar a operação.';
}

/**
 * A recusa da EDIÇÃO é exibida INTEIRA, sem tradução e sem corte.
 *
 * A diferença para a criação é o conteúdo da mensagem. Ali, a API recusa uma
 * venda contra a custódia de hoje e o texto é curto e previsível, então vale
 * reescrevê-lo com o ticker e a corretora à vista. Aqui, a API revalida a
 * SÉRIE INTEIRA com a operação já substituída e a recusa NOMEIA a venda
 * futura que ficaria sem lastro — data, quantidade e o id da operação. Nada
 * disso o front sabe reconstruir, e truncar a frase tiraria justamente a
 * parte que diz o que fazer: qual linha corrigir antes desta.
 *
 * Vale o mesmo para o 409 (conta arquivada, que a API nomeia) e para o 400 de
 * campo não editável, que vem com a razão escrita — trocar corretora é
 * desfazer e refazer, e é a própria API quem explica isso.
 */
export function describeOperationUpdateError(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'Não foi possível salvar a correção.';
  }

  if (error.status === 0) {
    return 'Não foi possível conectar. Verifique sua internet e tente novamente.';
  }

  const body = error.error as { message?: unknown } | null;
  const raw = Array.isArray(body?.message)
    ? body.message.filter((m): m is string => typeof m === 'string').join(' ')
    : typeof body?.message === 'string'
      ? body.message
      : '';

  if (raw) return raw;

  if (error.status === 404) {
    return 'Operação ou conta não encontrada. Recarregue a página e tente de novo.';
  }
  return 'Não foi possível salvar a correção.';
}
