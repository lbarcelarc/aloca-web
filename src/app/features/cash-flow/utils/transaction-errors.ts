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
/**
 * De onde veio a chamada que falhou.
 *
 * `estado` — pagar, despagar, cancelar, excluir: só mandam o id.
 * `formulario` — criar, editar, transferir: mandam campos, e um 400 é
 * validação, não defasagem.
 */
export type OrigemDoErro = 'estado' | 'formulario';

export function describeTransactionError(
  error: unknown,
  fallback: string,
  origem: OrigemDoErro = 'formulario',
): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;

  if (error.status === 0) {
    return 'Não foi possível conectar. Verifique sua internet e tente novamente.';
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

  /**
   * "A TELA ESTÁ DEFASADA" SAI DA AÇÃO, NÃO DA REDAÇÃO DA API.
   *
   * Aqui havia `/paga|PENDING/i.test(message)`, e ele estava PARCIALMENTE
   * morto — descoberto pela varredura de texto da API em 30/08/2026. Casava
   * "cancelar uma transação já paga" e "marcar como paga uma transação
   * PENDING", e NÃO casava "excluir um lançamento já **pago**": `paga` não
   * é prefixo de `pago`. O caminho mais comum dos três era o único sem o
   * complemento, e nada acusava — a frase da API aparecia certa, só sem a
   * saída.
   *
   * O conserto NÃO é acertar a regex. Regex sobre mensagem é a mesma
   * dependência de redação que já quebrou aqui na classificação da recusa
   * do snapshot, e que quebra de novo na próxima vez que alguém reescrever
   * a frase do outro lado.
   *
   * TAMBÉM NÃO DÁ PARA CLASSIFICAR SÓ POR STATUS, e essa é a diferença em
   * relação ao snapshot: lá 409 e 400 tinham um significado cada. Aqui 400
   * é tanto "o estado mudou embaixo de você" quanto "o formulário está
   * inválido" — o mesmo código para duas coisas opostas.
   *
   * Quem sabe distinguir é o CHAMADOR. Pagar, despagar, cancelar e excluir
   * não enviam nada além do id: um 400 ali só pode ser conflito de estado.
   * Salvar um formulário envia campos, e um 400 é validação. É informação
   * que o front tem de graça, e que a mensagem não carrega.
   */
  if (error.status === 400 && origem === 'estado') {
    return `${message}. Atualize a lista para ver o estado atual.`;
  }

  return message;
}
