import { HttpErrorResponse } from '@angular/common/http';

/**
 * A API do fluxo de caixa recusa em português e com frase única (não é o array
 * do class-validator), por exemplo:
 *
 *   { "message": "Não é possível excluir uma transação já paga", ... }
 *
 * A UI já esconde as ações que a API recusaria, então cair aqui normalmente
 * significa que a tela ficou defasada — outra aba pagou a parcela, ou a lista
 * foi carregada antes. Nesse caso a frase da API é melhor do que qualquer
 * mensagem genérica; só acrescentamos o que fazer a respeito.
 */
export function describeTransactionError(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;

  if (error.status === 0) {
    return 'Não foi possível falar com a API. Verifique sua conexão e tente novamente.';
  }

  if (error.status === 404) {
    return 'Esse lançamento não existe mais. Atualize a lista.';
  }

  const raw = (error.error as { message?: unknown } | null)?.message;
  const message = Array.isArray(raw)
    ? raw.filter((item): item is string => typeof item === 'string').join(' ')
    : typeof raw === 'string'
      ? raw
      : '';

  if (!message) return fallback;

  // O status virou PAID/CANCELED enquanto a tela mostrava outra coisa.
  if (error.status === 400 && /paga|PENDING/i.test(message)) {
    return `${message}. Atualize a lista para ver o estado atual.`;
  }

  return message;
}
