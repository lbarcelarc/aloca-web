import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { DashboardStore } from './dashboard.store';

describe('DashboardStore', () => {
  let store: DashboardStore;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [DashboardStore, provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(DashboardStore);
    http = TestBed.inject(HttpTestingController);
  });

  function requests() {
    return {
      summary: http.expectOne(`${environment.apiUrl}/dashboard/summary`),
      budgets: http.expectOne((r) => r.url === `${environment.apiUrl}/budgets`),
      pending: http.expectOne((r) => r.url === `${environment.apiUrl}/transactions`),
      balance: http.expectOne(`${environment.apiUrl}/accounts/summary`),
    };
  }

  it('dispara as fontes em paralelo, sem esperar uma pela outra', () => {
    store.loadAll();

    // Se houvesse forkJoin, todas sairiam juntas do mesmo jeito — mas
    // nenhuma resposta chegaria aos signals antes da última. O teste abaixo
    // (isolamento) é o que prova a diferença.
    const all = requests();
    expect(all.summary.request.method).toBe('GET');
    expect(all.pending.request.params.get('status')).toBe('PENDING');
  });

  it('cada bloco fica pronto assim que a sua resposta chega', () => {
    store.loadAll();
    const all = requests();

    all.budgets.flush([]);

    expect(store.budgetList().loading).toBe(false);
    expect(store.budgetList().data).toEqual([]);
    // As outras continuam carregando, sem serem afetadas.
    expect(store.summary().loading).toBe(true);
    expect(store.pending().loading).toBe(true);

    all.summary.flush({});
    all.pending.flush([]);
    expect(store.summary().loading).toBe(false);
  });

  it('erro em uma fonte não derruba as outras', () => {
    store.loadAll();
    const all = requests();

    all.summary.error(new ProgressEvent('error'), { status: 500, statusText: 'erro' });
    all.budgets.flush([{ id: 'b1' }]);
    all.pending.flush([]);

    expect(store.summary().error).toBe(true);
    expect(store.summary().data).toBeNull();
    // O bloco de orçamento segue com dado bom.
    expect(store.budgetList().error).toBe(false);
    expect(store.budgetList().data).toHaveLength(1);
  });

  it('recarrega apenas a fonte pedida', () => {
    store.loadAll();
    const all = requests();
    all.summary.error(new ProgressEvent('error'), { status: 500, statusText: 'erro' });
    all.budgets.flush([]);
    all.pending.flush([]);

    store.loadSummary();

    http.expectOne(`${environment.apiUrl}/dashboard/summary`).flush({});
    http.expectNone((r) => r.url === `${environment.apiUrl}/budgets`);
    expect(store.summary().error).toBe(false);
  });

  /** Resumo com N lançamentos, no formato que a API devolve. */
  function summaryWith(entries: number) {
    const totals = {
      pending: '0.00',
      paid: '0.00',
      canceled: '0.00',
      total: '0.00',
      count: { pending: entries, paid: 0, canceled: 0 },
    };
    return {
      referenceMonth: '2026-08-01',
      income: totals,
      expense: { ...totals, count: { pending: 0, paid: 0, canceled: 0 } },
      balance: { pending: '0.00', paid: '0.00', total: '0.00' },
    };
  }

  /** Saldo consolidado no formato da API; `accounts` é o que decide a trilha. */
  function balanceWith(accounts: number) {
    return {
      totalBalance: accounts > 0 ? '2540.75' : '0.00',
      accountCount: accounts,
      generatedAt: '2026-08-20T18:12:04.512Z',
    };
  }

  /** Responde as fontes do loadAll; o mês vem vazio ou com lançamento. */
  function loadAll(options: { classes: number; monthEntries: number; accounts?: number }) {
    store.loadAll();
    const all = requests();
    all.summary.flush({
      totalPatrimony: '0.00',
      compositionByClass: Array.from({ length: options.classes }, () => ({
        assetClass: 'ACAO',
        value: '1.00',
        percentage: '100.0000',
      })),
      taxLastMonth: null,
    });
    all.budgets.flush([]);
    all.pending.flush([]);
    all.balance.flush(balanceWith(options.accounts ?? 1));
    http
      .expectOne((r) => r.url === `${environment.apiUrl}/transactions/summary`)
      .flush(summaryWith(options.monthEntries));
  }

  it('mês vazio dispara o resumo de todos os meses; mês com lançamento não', () => {
    // A pergunta é "já lançou ALGUMA vez": quem lançou em julho e não lançou em
    // agosto não é usuário novo. Mas quem já tem lançamento no mês não precisa
    // da segunda consulta.
    loadAll({ classes: 1, monthEntries: 0 });
    const semMes = http.expectOne((r) => r.url === `${environment.apiUrl}/transactions/summary`);
    expect(semMes.request.params.has('month')).toBe(false);
    semMes.flush(summaryWith(0));

    expect(store.hasEntry()).toBe(false);
  });

  it('não consulta todos os meses quando o mês corrente já tem lançamento', () => {
    loadAll({ classes: 1, monthEntries: 2 });

    http.expectNone((r) => r.url === `${environment.apiUrl}/transactions/summary`);
    expect(store.hasEntry()).toBe(true);
  });

  it('as trilhas dos primeiros passos são independentes', () => {
    // Com investimento e sem lançamento, o cartão continua — quem registrou só
    // uma despesa não pode perder a orientação sobre investimentos, e
    // vice-versa.
    loadAll({ classes: 1, monthEntries: 0 });
    http
      .expectOne((r) => r.url === `${environment.apiUrl}/transactions/summary`)
      .flush(summaryWith(0));

    expect(store.hasInvestment()).toBe(true);
    expect(store.hasEntry()).toBe(false);
    expect(store.startPending()).toBe(true);
    // "Conta vazia" é outra coisa: aqui já existe investimento.
    expect(store.empty()).toBe(false);
  });

  it('o cartão some quando as trilhas foram cumpridas', () => {
    loadAll({ classes: 2, monthEntries: 1, accounts: 1 });

    expect(store.startPending()).toBe(false);
    expect(store.empty()).toBe(false);
  });

  it('conta sem nada é conta vazia', () => {
    loadAll({ classes: 0, monthEntries: 0, accounts: 0 });
    http
      .expectOne((r) => r.url === `${environment.apiUrl}/transactions/summary`)
      .flush(summaryWith(0));

    expect(store.empty()).toBe(true);
    expect(store.startPending()).toBe(true);
  });

  it('pede orçamento e pendências do mês corrente', () => {
    store.loadAll();
    const all = requests();

    expect(all.budgets.request.params.get('month')).toBe(`${store.month}-01`);
    expect(all.pending.request.params.get('month')).toBe(`${store.month}-01`);
    all.summary.flush({});
    all.budgets.flush([]);
    all.pending.flush([]);
    all.balance.flush(balanceWith(1));
  });

  it('sem conta cadastrada, os primeiros passos continuam abertos', () => {
    // A conta é obrigatória no lançamento: sem nenhuma, a trilha do fluxo de
    // caixa não está cumprida, mesmo com investimento e lançamento existindo.
    loadAll({ classes: 1, monthEntries: 2, accounts: 0 });

    expect(store.hasAccount()).toBe(false);
    expect(store.startPending()).toBe(true);
    // Mas não é conta vazia: já existe investimento.
    expect(store.empty()).toBe(false);
  });
});
