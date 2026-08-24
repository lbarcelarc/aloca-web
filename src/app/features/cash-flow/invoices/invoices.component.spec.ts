import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { CardInvoice } from '../../../core/models/account.models';
import { InvoicesComponent } from './invoices.component';

const CARTAO = {
  id: 'card-1',
  name: 'Nubank',
  type: 'CREDIT_CARD',
  closingDay: 25,
  dueDay: 5,
  initialBalance: '0.00',
  initialDate: '2026-08-01',
  paidIncome: '0.00',
  paidExpense: '1200.00',
  transfersIn: '0.00',
  transfersOut: '0.00',
  currentBalance: '-1200.00',
  disregardedBeforeInitialDate: { count: 0, net: '0.00' },
  archivedAt: null,
};

function invoice(overrides: Partial<CardInvoice> = {}): CardInvoice {
  return {
    accountId: 'card-1',
    accountName: 'Nubank',
    referenceMonth: '2026-10-01',
    closingDate: '2026-09-25',
    dueDate: '2026-10-05',
    closed: false,
    convention: {
      identifiedBy: 'A fatura é identificada pelo mês em que VENCE',
      closingRule: 'Compra no próprio dia do fechamento entra NESTA fatura',
      isNot:
        'Não é o mês em que a fatura fecha: com fechamento 25 e vencimento 5, a fatura de outubro fechou em 25/09',
    },
    purchases: '100.00',
    refunds: '0.00',
    total: '100.00',
    paid: '0.00',
    remaining: '100.00',
    items: [
      {
        id: 'tx-1',
        description: 'Geladeira',
        type: 'EXPENSE',
        amount: '100.00',
        purchaseDate: '2026-08-26',
        categoryName: 'Casa',
        installmentNumber: 1,
        installmentTotal: 12,
      },
    ],
    ...overrides,
  };
}

describe('InvoicesComponent', () => {
  let fixture: ComponentFixture<InvoicesComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(InvoicesComponent);
    http = TestBed.inject(HttpTestingController);
  });

  function render(): string {
    fixture.detectChanges();
    http.match((r) => r.url === `${environment.apiUrl}/accounts`).forEach((r) => r.flush([CARTAO]));
    fixture.detectChanges();
    http
      .expectOne(`${environment.apiUrl}/accounts/card-1/invoices`)
      .flush(['2026-10-01', '2026-09-01']);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/accounts/card-1/invoices/2026-10`).flush(invoice());
    fixture.detectChanges();
    // O `Intl` separa "R$" do número com espaço não-quebrável, e a variante
    // muda entre versões do Node — normalizar qualquer espaço evita um teste
    // que falha por causa do separador, não do conteúdo.
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
  }

  it('mostra a dívida e a fatura lado a lado, e explica por que diferem', () => {
    // Os dois números estão certos: 1.200 é o limite já comprometido, 100 é a
    // parcela desta fatura. Esconder um do outro faz parecer erro de conta.
    const text = render();

    expect(text).toContain('Dívida no cartão');
    expect(text).toContain('R$ 1.200,00');
    expect(text).toContain('Fatura de');
    expect(text).toContain('R$ 100,00');
    expect(text).toContain('compromete o limite');
    expect(text).toContain('apenas a parcela do mês');
  });

  it('renderiza a convenção que a API mandou, sem reescrever', () => {
    const text = render();

    expect(text).toContain('A fatura é identificada pelo mês em que VENCE');
    expect(text).toContain('Não é o mês em que a fatura fecha');
    expect(text).toContain('Compra no próprio dia do fechamento entra NESTA fatura');
  });

  it('paga a fatura com a competência VINDA DA FATURA, não digitada', () => {
    render();

    const component = fixture.componentInstance as unknown as {
      payFrom: { set(value: string): void };
      pay(): void;
    };
    component.payFrom.set('conta-1');
    component.pay();

    const request = http.expectOne(`${environment.apiUrl}/transactions/transfer`);
    const body = request.request.body as Record<string, string>;

    // O vínculo com a fatura é a competência, e ela é convenção de service:
    // um mês errado quitaria outra fatura em silêncio.
    expect(body['competenceDate']).toBe('2026-10-01');
    expect(body['toAccountId']).toBe('card-1');
    expect(body['fromAccountId']).toBe('conta-1');
    expect(body['amount']).toBe('100.00');
    request.flush({ id: 'tr-1' });
  });
});
