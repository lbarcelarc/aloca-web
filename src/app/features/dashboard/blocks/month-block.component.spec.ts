import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { DashboardStore } from '../dashboard.store';
import { MonthBlockComponent } from './month-block.component';

/** Molde do agregado, no formato que a API devolve. */
function summary(overrides: Record<string, unknown> = {}) {
  return {
    referenceMonth: '2026-08-01',
    income: {
      pending: '0.00',
      paid: '6500.00',
      canceled: '0.00',
      total: '6500.00',
      count: { pending: 0, paid: 1, canceled: 0 },
    },
    expense: {
      pending: '1200.00',
      paid: '300.00',
      canceled: '200.00',
      total: '1500.00',
      count: { pending: 2, paid: 1, canceled: 1 },
    },
    balance: { pending: '-1200.00', paid: '6200.00', total: '5000.00' },
    ...overrides,
  };
}

describe('MonthBlockComponent', () => {
  let fixture: ComponentFixture<MonthBlockComponent>;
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
    fixture = TestBed.createComponent(MonthBlockComponent);
  });

  function render(body: Record<string, unknown>): string {
    store.loadMonthSummary();
    http.expectOne((r) => r.url === `${environment.apiUrl}/transactions/summary`).flush(body);
    fixture.detectChanges();
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/ /g, ' ');
  }

  it('mostra os totais exatamente como a API mandou, sem somar nada aqui', () => {
    const content = render(summary());

    expect(content).toContain('R$ 6.500,00');
    expect(content).toContain('R$ 1.500,00');
    expect(content).toContain('R$ 5.000,00');
    // O cancelado (200,00) veio no payload mas não é dinheiro: não aparece
    // como total nem entra em conta nenhuma.
    expect(content).not.toContain('R$ 1.700,00');
  });

  it('diz que o total inclui pendente, senão o número parece caixa realizado', () => {
    const content = render(summary());

    expect(content).toContain('pago ou não');
    expect(content).toContain('há pendências aí dentro');
    expect(content).toContain('Cancelados ficam de fora');
  });

  it('saldo negativo é dito com palavra, não só com cor', () => {
    const content = render(
      summary({ balance: { pending: '0.00', paid: '-800.00', total: '-800.00' } }),
    );

    expect(content).toContain('− R$ 800,00');
    expect(content).toContain('faltando');
  });

  it('mês sem nenhum lançamento convida a lançar, em vez de mostrar zeros', () => {
    const content = render(
      summary({
        income: {
          pending: '0.00',
          paid: '0.00',
          canceled: '0.00',
          total: '0.00',
          count: { pending: 0, paid: 0, canceled: 0 },
        },
        expense: {
          pending: '0.00',
          paid: '0.00',
          canceled: '0.00',
          total: '0.00',
          count: { pending: 0, paid: 0, canceled: 0 },
        },
        balance: { pending: '0.00', paid: '0.00', total: '0.00' },
      }),
    );

    expect(content).toContain('Nada lançado em');
    expect(content).toContain('Lance o primeiro');
  });
});
