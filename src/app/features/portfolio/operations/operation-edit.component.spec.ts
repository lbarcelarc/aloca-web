import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { Operation, UpdateOperationResult } from '../../../core/models/portfolio.models';
import { OperationEditComponent } from './operation-edit.component';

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

function result(overrides: Partial<UpdateOperationResult> = {}): UpdateOperationResult {
  return {
    operation: buy(),
    cashMovementChange: 'UNCHANGED',
    detachedFromImportBatch: false,
    ...overrides,
  };
}

describe('OperationEditComponent', () => {
  let fixture: ComponentFixture<OperationEditComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  /** Abre o diálogo sobre uma operação e responde à carga de contas. */
  function render(operation: Operation): HTMLElement {
    fixture = TestBed.createComponent(OperationEditComponent);
    fixture.componentRef.setInput('operation', operation);
    fixture.componentRef.setInput('ticker', 'PETR4');
    fixture.componentRef.setInput('custodian', 'XP');
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http
      .match((request) => request.url === `${environment.apiUrl}/accounts`)
      .forEach((request) =>
        request.flush([
          { id: 5, name: 'Nubank', type: 'CHECKING', archivedAt: null },
          { id: 6, name: 'Inter', type: 'CHECKING', archivedAt: null },
        ]),
      );
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function text(element: HTMLElement): string {
    return (element.textContent ?? '').replace(/\s+/g, ' ');
  }

  function field(element: HTMLElement, id: string): HTMLInputElement | HTMLSelectElement {
    const found = element.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`);
    if (!found) throw new Error(`Campo #${id} não foi renderizado`);
    return found;
  }

  function type(element: HTMLElement, id: string, value: string): void {
    const input = field(element, id);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function save(element: HTMLElement): void {
    element.querySelector('form')?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  /** O corpo que saiu na única chamada de PATCH. */
  function sentBody(): Record<string, unknown> {
    const request = http.expectOne(
      (candidate) => candidate.method === 'PATCH' && candidate.url.endsWith('/operations/1'),
    );
    return request.request.body as Record<string, unknown>;
  }

  it('preenche o formulário com o valor da API, sem os zeros da escala fixa', () => {
    const element = render(buy());

    expect((field(element, 'edit-quantity') as HTMLInputElement).value).toBe('100');
    expect((field(element, 'edit-unitPrice') as HTMLInputElement).value).toBe('34,9');
    // "9.90" entra como "9,9": mesmo número, sem o zero que a escala fixa da
    // API acrescenta. Reenviar "9,9" não conta como mudança.
    expect((field(element, 'edit-fees') as HTMLInputElement).value).toBe('9,9');
    expect((field(element, 'edit-cashAccountId') as HTMLSelectElement).value).toBe('5');
  });

  it('não oferece ativo, corretora nem tipo, e diz por quê', () => {
    const element = render(buy());

    expect(element.querySelector('#edit-assetId')).toBeNull();
    expect(element.querySelector('#edit-custodianId')).toBeNull();
    expect(element.querySelector('#edit-type')).toBeNull();
    expect(text(element)).toContain('Tipo, ativo e corretora não se editam');
    expect(text(element)).toContain('excluindo esta operação e registrando de novo');
  });

  /**
   * O TESTE PELO NEGATIVO. O `select` de conta está preenchido e o formulário
   * o tem na mão — e ele NÃO pode entrar no corpo, porque `cashAccountId`
   * ausente é "não mexe" e presente com outro valor mexeria no saldo.
   */
  it('editar só a quantidade não manda cashAccountId no corpo', () => {
    const element = render(buy());
    type(element, 'edit-quantity', '120');
    save(element);

    const body = sentBody();
    expect(body).toEqual({ quantity: '120' });
    expect('cashAccountId' in body).toBe(false);
  });

  it('esvaziar as taxas manda null, que é o que zera o campo', () => {
    const element = render(buy());
    type(element, 'edit-fees', '');
    save(element);

    expect(sentBody()).toEqual({ fees: null });
  });

  it('escolher "Nenhuma" remove a ponte com o caixa, e o corpo diz isso', () => {
    const element = render(buy());
    type(element, 'edit-cashAccountId', '');
    save(element);

    expect(sentBody()).toEqual({ cashAccountId: null });
  });

  it('não chama a API quando nada mudou', () => {
    const element = render(buy());
    save(element);

    http.expectNone((candidate) => candidate.method === 'PATCH');
    expect(text(element)).toContain('Nada mudou nesta operação');
  });

  /**
   * A conta vinculada arquivada PRECISA aparecer no seletor. Sem a opção, o
   * campo abriria vazio e salvar qualquer outra correção mandaria
   * `cashAccountId: null` — apagando a transferência por causa de um item
   * faltando numa lista.
   */
  it('mantém a conta vinculada que não está entre as ativas', () => {
    const element = render(
      buy({
        cashMovement: {
          transactionId: 4,
          accountId: 7,
          direction: 'DEBIT',
          kind: 'TRANSFER',
          amount: '3499.90',
          paidAt: '2026-03-10T12:00:00.000Z',
        },
      }),
    );

    expect((field(element, 'edit-cashAccountId') as HTMLSelectElement).value).toBe('7');
    type(element, 'edit-quantity', '120');
    save(element);
    expect(sentBody()).toEqual({ quantity: '120' });
  });

  it('em provento não oferece quantidade, preço nem taxas', () => {
    const element = render(
      buy({ type: 'DIVIDEND', quantity: null, unitPrice: null, fees: null, cashMovement: null }),
    );

    expect(element.querySelector('#edit-quantity')).toBeNull();
    expect(element.querySelector('#edit-unitPrice')).toBeNull();
    expect(field(element, 'edit-operationDate')).toBeTruthy();
  });

  /**
   * ⚠️ O MESMO RÓTULO DA TELA DE REGISTRAR, E PELA MESMA RAZÃO.
   *
   * São duas telas que editam o mesmo campo. Um rótulo escrito duas vezes é
   * um rótulo que vai divergir — e aqui divergir significa uma tela dizendo
   * "data-ex" e a outra "data em que aconteceu" para o MESMO valor, com o
   * rendimento do mês dependendo de qual delas a pessoa usou.
   */
  it('em provento a data se chama DATA-EX aqui também', () => {
    const element = render(
      buy({ type: 'DIVIDEND', quantity: null, unitPrice: null, fees: null, cashMovement: null }),
    );

    const rotulo = element.querySelector<HTMLLabelElement>('label[for="edit-operationDate"]');
    expect(rotulo?.textContent?.trim()).toBe('Data-ex');
    expect(text(element)).not.toContain('Data em que aconteceu');
    // E diz a regra que separa as duas datas na edição.
    expect(text(element)).toContain('Não move o dinheiro');
  });

  it('em provento oferece a conta do dinheiro e a data do pagamento', () => {
    const element = render(
      buy({
        type: 'DIVIDEND',
        quantity: null,
        unitPrice: null,
        fees: null,
        cashMovement: {
          transactionId: 71,
          accountId: 5,
          direction: 'CREDIT',
          kind: 'INCOME',
          amount: '180.00',
          paidAt: '2026-08-14T12:00:00.000Z',
        },
      }),
    );

    expect(element.querySelector('#edit-cashAccountId')).not.toBeNull();
    const pagamento = field(element, 'edit-paymentDate') as HTMLInputElement;
    // Preenchida com a data da LINHA DE CAIXA, não com a data-ex.
    expect(pagamento.value).toBe('2026-08-14');
    expect(text(element)).toContain('receita do mês');
  });

  it('em compra a data continua sendo a do negócio, e não há data de pagamento', () => {
    const element = render(buy());
    expect(
      element
        .querySelector<HTMLLabelElement>('label[for="edit-operationDate"]')
        ?.textContent?.trim(),
    ).toBe('Data em que aconteceu');
    expect(element.querySelector('#edit-paymentDate')).toBeNull();
  });

  it('em desdobramento segue sem conta e sem os campos de valor', () => {
    const element = render(
      buy({ type: 'SPLIT', quantity: null, unitPrice: null, fees: null, cashMovement: null }),
    );
    expect(element.querySelector('#edit-quantity')).toBeNull();
    expect(element.querySelector('#edit-cashAccountId')).toBeNull();
    expect(text(element)).toContain('só a data e a observação');
  });

  it('avisa que corrigir linha importada a tira do lote', () => {
    const element = render(buy({ importBatchId: 8 }));
    expect(text(element)).not.toContain('desvincula do lote');

    type(element, 'edit-quantity', '120');
    expect(text(element)).toContain('desvincula do lote');
  });

  /**
   * A recusa de custódia vem inteira, com data e id da venda que ficaria sem
   * lastro. É a única parte que diz o que corrigir antes de tentar de novo.
   */
  it('mostra a mensagem de recusa da API inteira', () => {
    const element = render(buy());
    type(element, 'edit-quantity', '1');
    save(element);

    const longa =
      'A edição deixaria sem lastro a venda de 80 PETR4 de 2026-08-14 (operação ' +
      'c0ffee00-1111-4222-8333-444444444444): sobrariam 1 em custódia nessa corretora ' +
      'naquela data. Custódia e preço médio são calculados replicando o ledger inteiro.';
    http
      .expectOne((candidate) => candidate.method === 'PATCH')
      .flush(
        { message: longa, error: 'Bad Request', statusCode: 400 },
        { status: 400, statusText: 'Bad Request' },
      );
    fixture.detectChanges();

    expect(text(element)).toContain(longa.replace(/\s+/g, ' '));
  });

  it('mostra o 409 de conta arquivada como a API o escreveu', () => {
    const element = render(buy());
    type(element, 'edit-cashAccountId', '6');
    save(element);

    const conflito = 'A conta "Inter" está arquivada e não aceita lançamentos novos.';
    http
      .expectOne((candidate) => candidate.method === 'PATCH')
      .flush(
        { message: conflito, error: 'Conflict', statusCode: 409 },
        { status: 409, statusText: 'Conflict' },
      );
    fixture.detectChanges();

    expect(text(element)).toContain(conflito);
  });

  it('emite o resultado da API para a lista tratar', () => {
    const element = render(buy());
    let emitted: UpdateOperationResult | null = null;
    fixture.componentInstance.saved.subscribe((value) => (emitted = value));

    type(element, 'edit-quantity', '120');
    save(element);
    http.expectOne((candidate) => candidate.method === 'PATCH').flush(result());
    fixture.detectChanges();

    expect(emitted).not.toBeNull();
  });
});
