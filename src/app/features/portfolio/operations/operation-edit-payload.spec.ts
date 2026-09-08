import { describe, expect, it } from 'vitest';
import { Operation } from '../../../core/models/portfolio.models';
import { buildUpdatePayload, OperationEditValue } from './operation-edit-payload';

/** Compra como a API de produção devolve: escala fixa em tudo. */
function buy(overrides: Partial<Operation> = {}): Operation {
  return {
    id: 1,
    assetId: 2,
    custodianId: 3,
    type: 'BUY',
    operationDate: '2026-03-10',
    quantity: '100.00000000',
    unitPrice: '34.90000000',
    fees: '9.90',
    splitRatioFrom: null,
    splitRatioTo: null,
    bonusQuantity: null,
    bonusCostValue: null,
    totalAmount: null,
    notes: null,
    importBatchId: null,
    cashMovement: {
      transactionId: 4,
      accountId: 5,
      direction: 'DEBIT',
      kind: 'TRANSFER',
      amount: '3499.90',
      paidAt: '2026-03-10T12:00:00.000Z',
    },
    ...overrides,
  };
}

/** O formulário aberto sobre essa compra, ainda intocado. */
function pristine(overrides: Partial<OperationEditValue> = {}): OperationEditValue {
  return {
    quantity: '100',
    unitPrice: '34,9',
    fees: '9,90',
    operationDate: '2026-03-10',
    paymentDate: '',
    notes: '',
    cashAccountId: '5',
    ...overrides,
  };
}

describe('buildUpdatePayload', () => {
  it('não manda nada quando nada mudou', () => {
    expect(buildUpdatePayload(buy(), pristine())).toEqual({});
  });

  /**
   * O TESTE PELO NEGATIVO DESTA RODADA. `cashAccountId: null` remove a
   * transferência vinculada e muda o saldo da conta; mandá-lo por reflexo,
   * junto de uma correção de quantidade, apagaria a ponte com o caixa de quem
   * não pediu nada disso.
   */
  it('editar só a quantidade não manda cashAccountId no corpo', () => {
    const payload = buildUpdatePayload(buy(), pristine({ quantity: '120' }));

    expect(payload).toEqual({ quantity: '120' });
    expect('cashAccountId' in payload).toBe(false);
    expect('fees' in payload).toBe(false);
    expect('notes' in payload).toBe(false);
  });

  it('escala fixa da API não conta como mudança', () => {
    // "34.90000000" no dado, "34,9" no campo: mesma coisa.
    expect(buildUpdatePayload(buy(), pristine())).not.toHaveProperty('unitPrice');
    expect(buildUpdatePayload(buy(), pristine({ unitPrice: '34,90' }))).not.toHaveProperty(
      'unitPrice',
    );
    expect(buildUpdatePayload(buy(), pristine({ quantity: '100,00' }))).not.toHaveProperty(
      'quantity',
    );
  });

  it('taxas em branco viram null só quando havia taxa', () => {
    expect(buildUpdatePayload(buy(), pristine({ fees: '' }))).toEqual({ fees: null });
    expect(buildUpdatePayload(buy({ fees: null }), pristine({ fees: '' }))).toEqual({});
  });

  it('observação em branco vira null só quando havia observação', () => {
    expect(buildUpdatePayload(buy({ notes: 'nota antiga' }), pristine())).toEqual({ notes: null });
    expect(buildUpdatePayload(buy(), pristine({ notes: '   ' }))).toEqual({});
  });

  it('conta vazia remove a ponte; conta nova a move', () => {
    expect(buildUpdatePayload(buy(), pristine({ cashAccountId: '' }))).toEqual({
      cashAccountId: null,
    });
    expect(buildUpdatePayload(buy(), pristine({ cashAccountId: '6' }))).toEqual({
      cashAccountId: 6,
    });
  });

  it('operação sem caixa que ganha conta manda o id, e só ele', () => {
    const semCaixa = buy({ cashMovement: null });
    expect(buildUpdatePayload(semCaixa, pristine({ cashAccountId: '6' }))).toEqual({
      cashAccountId: 6,
    });
    expect(buildUpdatePayload(semCaixa, pristine({ cashAccountId: '' }))).toEqual({});
  });

  it('a máscara pt-BR sai como decimal da API', () => {
    expect(buildUpdatePayload(buy(), pristine({ unitPrice: '4.250,80' }))).toEqual({
      unitPrice: '4250.80',
    });
  });

  /**
   * Fora de compra e venda a API só aceita data e observação — os outros
   * campos respondem 400 com a razão escrita. A tela não os oferece, e o
   * payload também não os deixa vazar.
   */
  it('em provento, quantidade e preço NÃO entram no corpo', () => {
    const dividendo = buy({
      type: 'DIVIDEND',
      quantity: null,
      unitPrice: null,
      fees: null,
      totalAmount: '120.00',
      cashMovement: null,
    });

    const payload = buildUpdatePayload(
      dividendo,
      pristine({
        quantity: '999',
        unitPrice: '1',
        fees: '2',
        operationDate: '2026-03-11',
        cashAccountId: '',
      }),
    );

    // A data que muda aqui é a DATA-EX.
    expect(payload).toEqual({ operationDate: '2026-03-11' });
  });

  describe('provento: as duas datas e a conta', () => {
    const dividendo = (over: Record<string, unknown> = {}) =>
      buy({
        type: 'DIVIDEND',
        quantity: null,
        unitPrice: null,
        fees: null,
        totalAmount: '180.00',
        operationDate: '2026-07-20',
        cashMovement: {
          transactionId: 71,
          accountId: 5,
          direction: 'CREDIT',
          kind: 'INCOME',
          amount: '180.00',
          paidAt: '2026-08-14T12:00:00.000Z',
        },
        ...over,
      });

    const aberto = (over: Partial<OperationEditValue> = {}) =>
      pristine({ operationDate: '2026-07-20', paymentDate: '2026-08-14', ...over });

    it('não manda nada quando nada mudou — nem a data de pagamento', () => {
      // A data de pagamento vem da LINHA DE CAIXA, não da operação. Comparada
      // contra a data-ex, ela sairia no corpo em toda edição.
      expect(buildUpdatePayload(dividendo(), aberto())).toEqual({});
    });

    it('corrigir a DATA-EX não manda a data de pagamento junto', () => {
      // A regra oposta à da compra: o dinheiro entrou no dia em que entrou, e
      // arrastá-lo moveria o saldo de um mês por uma correção que não é sobre
      // ele.
      expect(buildUpdatePayload(dividendo(), aberto({ operationDate: '2026-07-22' }))).toEqual({
        operationDate: '2026-07-22',
      });
    });

    it('mover o PAGAMENTO manda só ele', () => {
      expect(buildUpdatePayload(dividendo(), aberto({ paymentDate: '2026-09-03' }))).toEqual({
        paymentDate: '2026-09-03',
      });
    });

    it('a conta do dinheiro é editável em provento — não só em compra e venda', () => {
      // Antes da ponte do provento, `buildUpdatePayload` saía por `isTrade`
      // ANTES de olhar para a conta: o campo apareceria na tela e o corpo
      // sairia sem ele, em silêncio.
      expect(buildUpdatePayload(dividendo(), aberto({ cashAccountId: '9' }))).toEqual({
        cashAccountId: 9,
      });
      expect(buildUpdatePayload(dividendo(), aberto({ cashAccountId: '' }))).toEqual({
        cashAccountId: null,
      });
    });

    it('sem movimento de caixa, informar a data de pagamento não a inventa sozinha', () => {
      // Sem conta escolhida não há crédito para datar; a API usaria a data-ex.
      const semCaixa = dividendo({ cashMovement: null });
      expect(buildUpdatePayload(semCaixa, aberto({ cashAccountId: '', paymentDate: '' }))).toEqual(
        {},
      );
    });
  });

  it('data só entra quando muda, comparando pelo dia', () => {
    const comHora = buy({ operationDate: '2026-03-10' });
    expect(buildUpdatePayload(comHora, pristine())).toEqual({});
    expect(buildUpdatePayload(comHora, pristine({ operationDate: '2026-04-01' }))).toEqual({
      operationDate: '2026-04-01',
    });
  });
});
