import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { DashboardStore } from '../dashboard.store';
import { BalanceBlockComponent } from './balance-block.component';

/**
 * A COMPARAÇÃO DÍVIDA × FATURA, LIDA NA TELA.
 *
 * Este bloco não tinha teste, e a frase que ele imprimia era uma afirmação sem
 * conferência: "inclui as parcelas que vencem nos próximos meses, por isso é
 * maior que a fatura". Medido na produção em 25/08/2026, ela apareceu sob uma
 * dívida de R$ 0,00 logo abaixo de uma fatura de R$ 455,00 — dizendo que zero
 * era o maior dos dois. A causa é o corte por `initialDate` do cartão, que a
 * fatura não tem.
 *
 * Nada disso aparece em teste que chama método: o `computed` estava certo o
 * tempo todo, o que faltava era a tela usá-lo.
 */
function card(overrides: Record<string, unknown> = {}) {
  return {
    id: 'card-1',
    name: 'Nubank',
    type: 'CREDIT_CARD',
    closingDay: 4,
    dueDay: 11,
    initialBalance: '0.00',
    initialDate: '2026-08-24',
    paidIncome: '0.00',
    paidExpense: '0.00',
    transfersIn: '0.00',
    transfersOut: '0.00',
    currentBalance: '0.00',
    disregardedBeforeInitialDate: { count: 0, net: '0.00' },
    archivedAt: null,
    ...overrides,
  };
}

function invoice(overrides: Record<string, unknown> = {}) {
  return {
    accountId: 'card-1',
    accountName: 'Nubank',
    referenceMonth: '2026-09-01',
    closingDate: '2026-09-04',
    dueDate: '2026-09-11',
    closed: false,
    convention: { identifiedBy: 'A fatura é identificada pelo mês em que VENCE' },
    purchases: '455.00',
    refunds: '0.00',
    total: '455.00',
    paid: '0.00',
    remaining: '455.00',
    items: [],
    ...overrides,
  };
}

function summary(overrides: Record<string, unknown> = {}) {
  return {
    totalBalance: '0.00',
    accountCount: 1,
    creditCardDebt: '0.00',
    creditCardCount: 1,
    generatedAt: '2026-08-25T18:12:04.512Z',
    ...overrides,
  };
}

describe('BalanceBlockComponent', () => {
  let fixture: ComponentFixture<BalanceBlockComponent>;
  let http: HttpTestingController;
  let store: DashboardStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        DashboardStore,
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    store = TestBed.inject(DashboardStore);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BalanceBlockComponent);
  });

  function render(
    consolidado: Record<string, unknown>,
    cartoes: Record<string, unknown>[],
    faturas: Record<string, unknown>[],
  ): string {
    store.loadBalance();
    http.expectOne((r) => r.url === `${environment.apiUrl}/accounts/summary`).flush(consolidado);
    fixture.detectChanges();
    http.match((r) => r.url === `${environment.apiUrl}/accounts`).forEach((r) => r.flush(cartoes));
    fixture.detectChanges();
    for (const fatura of faturas) {
      const call = http.match((r) =>
        r.url.startsWith(
          `${environment.apiUrl}/accounts/${fatura['accountId'] as string}/invoices/`,
        ),
      );
      call.forEach((r) => r.flush(fatura));
    }
    fixture.detectChanges();
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
  }

  it('caso comum: a dívida é MAIOR que a fatura e a tela diz isso', () => {
    // 12x de 1.200: o limite inteiro foi comprometido hoje, a fatura cobra 100.
    const text = render(
      summary({ creditCardDebt: '1200.00' }),
      [card({ currentBalance: '-1200.00', paidExpense: '1200.00' })],
      [invoice({ total: '100.00' })],
    );

    expect(text).toContain('maior que a fatura');
    expect(text).not.toContain('MENOR que a fatura');
    expect(text).not.toContain('igual à fatura');
  });

  it('dívida zerada por corte de data: a tela NÃO afirma que é a maior', () => {
    // O caso medido: 4 compras anteriores ao initialDate do cartão.
    const text = render(
      summary({ creditCardDebt: '0.00' }),
      [card({ disregardedBeforeInitialDate: { count: 4, net: '-535.00' } })],
      [invoice()],
    );

    // TESTE PELO NEGATIVO: a frase falsa não pode estar na tela.
    expect(text).not.toContain('por isso é maior que a fatura');
    expect(text).toContain('MENOR que a fatura');
    expect(text).toContain('parece erro e não é');
    expect(text).toContain('4 compra(s) paga(s)');
    expect(text).toContain('R$ 535,00');
    expect(text).not.toContain('-R$ 535,00');
  });

  it('igualdade: nenhuma das duas frases servia, e agora há uma', () => {
    const text = render(
      summary({ creditCardDebt: '455.00' }),
      [card({ currentBalance: '-455.00', paidExpense: '455.00' })],
      [invoice()],
    );

    expect(text).toContain('igual à fatura');
    expect(text).not.toContain('maior que a fatura');
    expect(text).not.toContain('MENOR que a fatura');
  });

  it('TESTE PELO NEGATIVO: com dois cartões não afirma comparação nenhuma', () => {
    // O outro lado seria a SOMA das faturas, e somar dinheiro no front é o
    // cálculo financeiro que este projeto não faz. Sem o par, nenhuma frase.
    const text = render(
      summary({ creditCardDebt: '1200.00', creditCardCount: 2 }),
      [
        card({ id: 'card-1', currentBalance: '-700.00' }),
        card({ id: 'card-2', name: 'Itaú', currentBalance: '-500.00' }),
      ],
      [invoice({ total: '100.00' }), invoice({ accountId: 'card-2', total: '80.00' })],
    );

    expect(text).toContain('inclui as parcelas que vencem nos próximos meses');
    expect(text).not.toContain('maior que a fatura');
    expect(text).not.toContain('MENOR que a fatura');
    expect(text).not.toContain('igual à fatura');
  });

  it('TESTE PELO NEGATIVO: sem desconsiderado, não inventa razão para a diferença', () => {
    const text = render(summary({ creditCardDebt: '0.00' }), [card()], [invoice()]);

    expect(text).toContain('MENOR que a fatura');
    expect(text).not.toContain('compra(s) paga(s)');
    expect(text).toContain('agrupa por competência');
  });
});
