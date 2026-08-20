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
      goals: http.expectOne(`${environment.apiUrl}/goals`),
    };
  }

  it('dispara as quatro fontes em paralelo, sem esperar uma pela outra', () => {
    store.loadAll();

    // Se houvesse forkJoin, as quatro sairiam juntas do mesmo jeito — mas
    // nenhuma resposta chegaria aos signals antes da última. O teste abaixo
    // (isolamento) é o que prova a diferença.
    const all = requests();
    expect(all.summary.request.method).toBe('GET');
    expect(all.pending.request.params.get('status')).toBe('PENDING');
  });

  it('cada bloco fica pronto assim que a sua resposta chega', () => {
    store.loadAll();
    const all = requests();

    all.goals.flush([]);

    expect(store.goalList().loading).toBe(false);
    expect(store.goalList().data).toEqual([]);
    // As outras continuam carregando, sem serem afetadas.
    expect(store.summary().loading).toBe(true);
    expect(store.budgetList().loading).toBe(true);

    all.summary.flush({});
    all.budgets.flush([]);
    all.pending.flush([]);
    expect(store.summary().loading).toBe(false);
  });

  it('erro em uma fonte não derruba as outras', () => {
    store.loadAll();
    const all = requests();

    all.summary.error(new ProgressEvent('error'), { status: 500, statusText: 'erro' });
    all.goals.flush([{ id: 'g1' }]);
    all.budgets.flush([]);
    all.pending.flush([]);

    expect(store.summary().error).toBe(true);
    expect(store.summary().data).toBeNull();
    // O bloco de metas segue com dado bom.
    expect(store.goalList().error).toBe(false);
    expect(store.goalList().data).toHaveLength(1);
  });

  it('recarrega apenas a fonte pedida', () => {
    store.loadAll();
    const all = requests();
    all.summary.error(new ProgressEvent('error'), { status: 500, statusText: 'erro' });
    all.goals.flush([]);
    all.budgets.flush([]);
    all.pending.flush([]);

    store.loadSummary();

    http.expectOne(`${environment.apiUrl}/dashboard/summary`).flush({});
    http.expectNone(`${environment.apiUrl}/goals`);
    expect(store.summary().error).toBe(false);
  });

  it('não toca no módulo de IA ao abrir a tela', () => {
    store.loadAll();
    const all = requests();

    // Os números vêm do endpoint próprio: abrir o dashboard não passa pelo
    // ai-insights, e não custa geração nenhuma.
    http.expectNone((r) => r.url === `${environment.apiUrl}/ai-insights/summary`);
    expect(store.insight().loading).toBe(false);
    expect(store.insight().data).toBeNull();
    all.summary.flush({});
    all.budgets.flush([]);
    all.pending.flush([]);
    all.goals.flush([]);
  });

  it('a geração do texto recarrega os números da fonte deles, não da resposta do LLM', () => {
    // O texto afirma comentar "os mesmos números que você já viu acima". A
    // resposta do ai-insights traz números junto, e eles são ignorados de
    // propósito: voltar a lê-los recriaria a dependência que a migração
    // desfez. A frase segue verdadeira porque a tela recarrega do
    // /dashboard/summary depois de gerar.
    store.loadAll();
    const all = requests();
    all.summary.flush({ totalPatrimony: '100.00' });
    all.budgets.flush([]);
    all.pending.flush([]);
    all.goals.flush([]);

    store.generateInsight();
    http
      .expectOne((r) => r.url === `${environment.apiUrl}/ai-insights/summary`)
      .flush({ data: { totalPatrimony: '999.99' }, insight: 'texto' });

    expect(store.insight().data?.insight).toBe('texto');
    // A recarga é silenciosa: o número já exibido não pisca de volta para
    // "Somando seu patrimônio…" enquanto a resposta não chega.
    const reload = http.expectOne(`${environment.apiUrl}/dashboard/summary`);
    expect(store.summary().loading).toBe(false);
    expect(store.summary().data?.totalPatrimony).toBe('100.00');
    reload.flush({ totalPatrimony: '250.00' });
    expect(store.summary().data?.totalPatrimony).toBe('250.00');
  });

  it('falha na geração do texto não derruba os números já carregados', () => {
    store.loadAll();
    const all = requests();
    all.summary.flush({ totalPatrimony: '100.00' });
    all.budgets.flush([]);
    all.pending.flush([]);
    all.goals.flush([]);

    store.generateInsight();
    http
      .expectOne((r) => r.url === `${environment.apiUrl}/ai-insights/summary`)
      .error(new ProgressEvent('error'), { status: 500, statusText: 'erro' });

    expect(store.insight().error).toBe(true);
    // Sem recarga: a tela mantém o número que já tinha.
    http.expectNone(`${environment.apiUrl}/dashboard/summary`);
    expect(store.summary().data?.totalPatrimony).toBe('100.00');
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

  /** Responde as quatro fontes; o mês vem vazio ou com lançamento. */
  function loadAll(options: { classes: number; monthEntries: number }) {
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
    all.goals.flush([]);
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

  it('as duas trilhas dos primeiros passos são independentes', () => {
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

  it('o cartão some quando as duas trilhas foram cumpridas', () => {
    loadAll({ classes: 2, monthEntries: 1 });

    expect(store.startPending()).toBe(false);
    expect(store.empty()).toBe(false);
  });

  it('conta sem nada é conta vazia', () => {
    loadAll({ classes: 0, monthEntries: 0 });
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
    all.goals.flush([]);
  });
});
