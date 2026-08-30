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
    expect(describeTransactionError(error, 'falhou', 'estado')).toBe(
      'Não é possível excluir uma transação já paga. Atualize a lista para ver o estado atual.',
    );
  });

  it('trata a recusa de edição fora do estado PENDING', () => {
    const error = apiError(400, 'Só é possível editar uma transação PENDING');
    expect(describeTransactionError(error, 'falhou', 'estado')).toContain('Atualize a lista');
  });

  /**
   * A CLASSIFICAÇÃO SAI DA AÇÃO, NÃO DA REDAÇÃO — e o defeito que motivou a
   * troca estava vivo aqui embaixo.
   *
   * O que havia era `/paga|PENDING/i` sobre a mensagem. Ele casava
   * "cancelar uma transação já paga" e "editar uma transação PENDING", e
   * NÃO casava "excluir um lançamento já **pago**": `paga` não é prefixo de
   * `pago`. Os dois testes acima usavam a redação que casava, então a suíte
   * ficava verde sobre o caminho mais usado dos três, que era justamente o
   * que não funcionava. Achado pela varredura de texto da API, não por aqui.
   */
  it('TESTE PELO NEGATIVO: não depende da palavra "paga" nem de "PENDING"', () => {
    // A mensagem NÃO pode conter "paga" nem "PENDING" em lugar nenhum, nem
    // DENTRO de outra palavra: escrita como "…já pago. Desfaça o
    // pagamento", ela casava o regex antigo por dentro de "pagamento" e o
    // teste passava com a regra velha no lugar — exatamente o defeito que
    // ele existe para pegar. Confirmado por mutação.
    const mudou = apiError(400, 'Este lançamento mudou de situação');

    expect(describeTransactionError(mudou, 'falhou', 'estado')).toBe(
      'Este lançamento mudou de situação. Atualize a lista para ver o estado atual.',
    );
  });

  /**
   * A diferença em relação à recusa do snapshot, onde o status bastou: aqui
   * 400 é tanto "o estado mudou embaixo de você" quanto "o formulário está
   * inválido". Mandar atualizar a lista sobre um campo mal preenchido é
   * conselho errado com cara de certeza.
   */
  it('TESTE PELO NEGATIVO: num formulário, o mesmo 400 NÃO manda atualizar a lista', () => {
    const validacao = apiError(400, 'O tipo da transação não corresponde ao tipo da categoria');

    expect(describeTransactionError(validacao, 'falhou')).not.toContain('Atualize a lista');
  });

  it('TESTE PELO NEGATIVO: 409 de ação de estado não ganha o complemento', () => {
    // O complemento é do 400 de estado defasado. Um 409 traz a razão e a
    // saída dentro dele.
    const vinculada = apiError(409, 'Esta linha pertence a uma operação de investimento');

    expect(describeTransactionError(vinculada, 'falhou', 'estado')).toBe(
      'Esta linha pertence a uma operação de investimento',
    );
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
