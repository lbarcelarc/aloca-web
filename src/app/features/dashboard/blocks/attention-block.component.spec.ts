import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { AttentionBlockComponent } from './attention-block.component';
import { DashboardStore } from '../dashboard.store';

const SUMMARY = {
  totalPatrimony: '19163.46',
  compositionByClass: [],
  taxLastMonth: {
    referenceMonth: '2026-07-01',
    totalTaxDueViaDarf: '1350.00',
    totalIrWithheldAtSource: '0.00',
    darfDueDate: '2026-08-31',
  },
  generatedAt: '2026-08-19T00:18:22.106Z',
};

const BUDGET_ESTOURADO = {
  id: 'b1',
  categoryId: 'c1',
  category: { id: 'c1', name: 'Mercado', type: 'EXPENSE', color: null, icon: null },
  referenceMonth: '2026-08-01',
  limitAmount: '800.00',
  spent: '1200.00',
};

describe('AttentionBlockComponent', () => {
  let fixture: ComponentFixture<AttentionBlockComponent>;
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
    fixture = TestBed.createComponent(AttentionBlockComponent);
  });

  function load(options: {
    summary?: Record<string, unknown>;
    budgets?: Record<string, unknown>[];
    pending?: Record<string, unknown>[];
    failSummary?: boolean;
  }): HTMLElement {
    store.loadAll();
    const summary = http.expectOne(`${environment.apiUrl}/dashboard/summary`);
    if (options.failSummary) {
      summary.error(new ProgressEvent('error'), { status: 500, statusText: 'erro' });
    } else {
      summary.flush(options.summary ?? SUMMARY);
    }
    http.expectOne((r) => r.url === `${environment.apiUrl}/budgets`).flush(options.budgets ?? []);
    http
      .expectOne((r) => r.url === `${environment.apiUrl}/transactions`)
      .flush(options.pending ?? []);
    http.expectOne(`${environment.apiUrl}/goals`).flush([]);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function text(element: HTMLElement): string {
    return (element.textContent ?? '').replace(/ /g, ' ');
  }

  it('lista o DARF a pagar apontando o mês apurado e o vencimento', () => {
    const content = text(load({ summary: SUMMARY }));

    expect(content).toContain('DARF de R$ 1.350,00 a pagar');
    expect(content).toContain('Julho de 2026');
    expect(content).toContain('31/08/2026');
  });

  it('lista orçamento estourado com o gasto e o limite', () => {
    const content = text(load({ summary: SUMMARY, budgets: [BUDGET_ESTOURADO] }));

    expect(content).toContain('Orçamento de Mercado estourado');
    expect(content).toContain('R$ 1.200,00');
    expect(content).toContain('R$ 800,00');
  });

  it('não fala mais em alvo de alocação', () => {
    // O alerta de concentração era calculado contra uma meta de alocação, e
    // saiu com o módulo de rebalanceamento. O bloco continua, com as outras
    // fontes — o que não pode acontecer é sobrar a frase sem o cálculo.
    const content = text(
      load({
        summary: SUMMARY,
        pending: [{ id: 't1', dueDate: '2026-08-20', description: 'Mercado', amount: '1200.00' }],
      }),
    );

    expect(content).toContain('DARF de R$ 1.350,00 a pagar');
    expect(content).toContain('1 lançamento pendente neste mês');
    expect(content).not.toContain('alvo de alocação');
  });

  it('não quebra quando a apuração do mês anterior falhou na API', () => {
    // taxLastMonth vem null: some o item de DARF, o resto do bloco fica de pé.
    const content = text(
      load({
        summary: { ...SUMMARY, taxLastMonth: null },
        budgets: [BUDGET_ESTOURADO],
      }),
    );

    expect(content).not.toContain('DARF');
    expect(content).toContain('Orçamento de Mercado estourado');
    expect(content).not.toContain('Parte das verificações não pôde ser feita agora');
  });

  it('conta os lançamentos pendentes sem somar valores', () => {
    const content = text(
      load({
        summary: SUMMARY,
        pending: [
          { id: 't1', dueDate: '2026-08-20', description: 'Mercado', amount: '1200.00' },
          { id: 't2', dueDate: '2026-08-10', description: 'Luz', amount: '300.00' },
        ],
      }),
    );

    expect(content).toContain('2 lançamentos pendentes neste mês');
    expect(content).toContain('10/08/2026');
    expect(content).toContain('Luz');
    // A soma dos pendentes não existe na API e não é inventada aqui.
    expect(content).not.toContain('R$ 1.500,00');
  });

  it('diz que não há nada pendente quando não há', () => {
    const content = text(
      load({
        summary: {
          ...SUMMARY,
          taxLastMonth: { ...SUMMARY.taxLastMonth, totalTaxDueViaDarf: '0.00' },
        },
      }),
    );

    expect(content).toContain('Nada pendente agora');
  });

  it('mostra o que conseguiu e avisa quando uma fonte falhou', () => {
    const content = text(load({ failSummary: true, budgets: [BUDGET_ESTOURADO] }));

    // O orçamento carregou; o resumo não. O bloco não fica em branco.
    expect(content).toContain('Orçamento de Mercado estourado');
    expect(content).toContain('Parte das verificações não pôde ser feita agora');
  });
});
