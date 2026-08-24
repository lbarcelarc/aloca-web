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

  /** `YYYY-MM-01` de N meses, do mais novo para o mais antigo, como a API manda. */
  function meses(total: number): string[] {
    return Array.from({ length: total }, (_, index) => {
      const month = 10 - index;
      const year = 2026 + Math.floor((month - 1) / 12);
      const normalized = ((((month - 1) % 12) + 12) % 12) + 1;
      return `${year}-${String(normalized).padStart(2, '0')}-01`;
    });
  }

  function render(months = ['2026-10-01', '2026-09-01'], data = invoice()): string {
    fixture.detectChanges();
    http.match((r) => r.url === `${environment.apiUrl}/accounts`).forEach((r) => r.flush([CARTAO]));
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/accounts/card-1/invoices`).flush(months);
    fixture.detectChanges();
    http
      .expectOne(`${environment.apiUrl}/accounts/card-1/invoices/${months[0].slice(0, 7)}`)
      .flush(data);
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

  /**
   * CORTE NA FAIXA DE MESES. A lista cresce um item por mês para sempre: uma
   * compra em 12x abre doze meses de uma vez, e anos de histórico virariam uma
   * parede de botões empurrando a fatura para fora da tela.
   */
  it('mostra os doze meses mais recentes e DIZ quantos ficaram de fora', () => {
    const text = render(meses(30));

    const botoes = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.months .month'),
    );
    expect(botoes).toHaveLength(12);
    // O corte nunca é silencioso: sem o número, a tela pareceria dizer que não
    // existe fatura mais antiga.
    expect(text).toContain('Mais 18 meses anteriores');
  });

  it('o botão traz os anteriores aos poucos, e some quando acabam', () => {
    render(meses(20));

    const mais = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.months button'),
    ).find((button) => (button.textContent ?? '').includes('anteriores')) as HTMLElement;
    mais.click();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.months .month')).toHaveLength(
      20,
    );
    expect((fixture.nativeElement as HTMLElement).textContent ?? '').not.toContain('anteriores');
  });

  it('com poucos meses não aparece corte nenhum', () => {
    const text = render(meses(3));

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.months .month')).toHaveLength(
      3,
    );
    expect(text).not.toContain('anteriores');
  });

  /**
   * ESTORNO MAIOR QUE AS COMPRAS — medido na produção em 24/08/2026: `total` e
   * `remaining` voltam NEGATIVOS. Sem esta guarda a tela ofereceria pagar a
   * fatura e mandaria uma transferência de valor negativo para o cartão.
   */
  it('fatura negativa por estorno não oferece pagamento, e explica que é crédito', () => {
    const text = render(
      ['2026-10-01'],
      invoice({ refunds: '110.00', total: '-10.00', remaining: '-10.00' }),
    );

    expect(text).toContain('Nada a pagar');
    expect(text).toContain('crédito a seu favor');
    expect(text).not.toContain('Pagar esta fatura');
  });

  it('fatura zerada também não oferece pagamento', () => {
    const text = render(['2026-10-01'], invoice({ paid: '100.00', remaining: '0.00' }));

    expect(text).toContain('Nada a pagar');
    expect(text).not.toContain('Pagar esta fatura');
  });
});
