import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { describeTransactionError } from './transaction-errors';

/** Respostas reais da API de produção, copiadas na sondagem dos contratos. */
function apiError(status: number, message: unknown): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: { message, statusCode: status } });
}

describe('describeTransactionError', () => {
  it('explica o que fazer quando a parcela já foi paga', () => {
    const error = apiError(400, 'Não é possível excluir uma transação já paga');
    expect(describeTransactionError(error, 'falhou')).toBe(
      'Não é possível excluir uma transação já paga. Atualize a lista para ver o estado atual.',
    );
  });

  it('trata a recusa de edição fora do estado PENDING', () => {
    const error = apiError(400, 'Só é possível editar uma transação PENDING');
    expect(describeTransactionError(error, 'falhou')).toContain('Atualize a lista');
  });

  it('devolve a frase da API quando não sabe explicar melhor', () => {
    const error = apiError(400, 'Tipo da transação não corresponde ao tipo da categoria');
    expect(describeTransactionError(error, 'falhou')).toBe(
      'Tipo da transação não corresponde ao tipo da categoria',
    );
  });

  it('trata 404 e falha de rede', () => {
    expect(describeTransactionError(apiError(404, 'Not found'), 'falhou')).toContain(
      'não existe mais',
    );
    expect(describeTransactionError(new HttpErrorResponse({ status: 0 }), 'falhou')).toContain(
      'Verifique sua internet',
    );
  });

  it('cai no fallback quando o erro não veio da API', () => {
    expect(describeTransactionError(new Error('boom'), 'falhou')).toBe('falhou');
  });
});
