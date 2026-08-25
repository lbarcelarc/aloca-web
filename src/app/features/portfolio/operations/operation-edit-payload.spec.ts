import { describe, expect, it } from 'vitest';
import { Operation } from '../../../core/models/portfolio.models';
import { buildUpdatePayload, OperationEditValue } from './operation-edit-payload';

/** Compra como a API de produção devolve: escala fixa em tudo. */
function buy(overrides: Partial<Operation> = {}): Operation {
  return {
    id: 'op-1',
    assetId: 'asset-1',
    custodianId: 'cust-1',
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
      transactionId: 'tx-1',
      accountId: 'acc-1',
      direction: 'DEBIT',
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
    notes: '',
    cashAccountId: 'acc-1',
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
    expect(buildUpdatePayload(buy(), pristine({ cashAccountId: 'acc-2' }))).toEqual({
      cashAccountId: 'acc-2',
    });
  });

  it('operação sem caixa que ganha conta manda o id, e só ele', () => {
    const semCaixa = buy({ cashMovement: null });
    expect(buildUpdatePayload(semCaixa, pristine({ cashAccountId: 'acc-2' }))).toEqual({
      cashAccountId: 'acc-2',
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
  it('em provento, só data e observação entram no corpo', () => {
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
      pristine({ quantity: '999', unitPrice: '1', fees: '2', operationDate: '2026-03-11' }),
    );

    expect(payload).toEqual({ operationDate: '2026-03-11' });
  });

  it('data só entra quando muda, comparando pelo dia', () => {
    const comHora = buy({ operationDate: '2026-03-10' });
    expect(buildUpdatePayload(comHora, pristine())).toEqual({});
    expect(buildUpdatePayload(comHora, pristine({ operationDate: '2026-04-01' }))).toEqual({
      operationDate: '2026-04-01',
    });
  });
});
