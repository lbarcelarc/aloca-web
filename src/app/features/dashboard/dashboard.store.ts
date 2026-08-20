import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { Budget, TransactionsSummary } from '../../core/models/cash-flow.models';
import { DashboardSummary } from '../../core/models/dashboard.models';
import { InsightsSummary } from '../../core/models/insights.models';
import { Goal } from '../../core/models/goal.models';
import { Transaction } from '../../core/models/cash-flow.models';
import { BudgetsService } from '../../core/services/budgets.service';
import { GoalsService } from '../../core/services/goals.service';
import { TransactionsService } from '../../core/services/transactions.service';
import { currentMonth } from '../../shared/format/month';
import { DashboardService } from './services/dashboard.service';
import { InsightsService } from './services/insights.service';

/** Estado de uma fonte do dashboard, isolado das demais. */
export interface Block<T> {
  loading: boolean;
  error: boolean;
  data: T | null;
}

function idle<T>(): Block<T> {
  return { loading: true, error: false, data: null };
}

/** Fonte que só sai quando alguém pede: nem carregando, nem pronta. */
function untouched<T>(): Block<T> {
  return { loading: false, error: false, data: null };
}

/**
 * Estado do dashboard, uma fatia por fonte.
 *
 * As chamadas saem **em paralelo e independentes** — nada de
 * `forkJoin`. É a primeira tela da sessão, então provavelmente pega o cold
 * start do Render (até ~50 s). Amarrar tudo num único observable faria o bloco
 * mais lento decidir quando a tela aparece, e uma falha isolada apagaria
 * blocos que já teriam dado certo.
 *
 * Cada bloco expõe `loading`, `error` e `data`, e cada um pode ser recarregado
 * sozinho pelo botão de "tentar de novo" da sua área.
 *
 * O TEXTO DA IA É A QUINTA FONTE, e é a única que não sai sozinha: a API só o
 * gera com `includeInsight=true`, o que significa uma chamada de LLM (0,8–1,5 s
 * e token gasto) a cada abertura do dashboard. Abrir a tela não é o mesmo que
 * querer ler a interpretação, então quem dispara é o botão do bloco.
 */
@Injectable()
export class DashboardStore {
  private readonly dashboard = inject(DashboardService);
  private readonly insights = inject(InsightsService);
  private readonly budgets = inject(BudgetsService);
  private readonly transactions = inject(TransactionsService);
  private readonly goals = inject(GoalsService);

  readonly summary = signal<Block<DashboardSummary>>(idle());
  /** Só sai por clique — ver a nota da classe. */
  readonly insight = signal<Block<InsightsSummary>>(untouched());
  readonly budgetList = signal<Block<Budget[]>>(idle());
  readonly pending = signal<Block<Transaction[]>>(idle());
  readonly goalList = signal<Block<Goal[]>>(idle());
  readonly monthSummary = signal<Block<TransactionsSummary>>(idle());
  /**
   * Resumo SEM mês — "essa pessoa já lançou alguma coisa alguma vez?".
   *
   * Existe só para o cartão de primeiros passos saber se a trilha do fluxo de
   * caixa já foi cumprida: quem lançou em julho e não lançou em agosto não é
   * usuário novo, e não pode voltar a receber orientação de primeira vez.
   *
   * Sai apenas quando o mês corrente vem VAZIO — quem já tem lançamento no mês
   * não gera requisição nenhuma.
   */
  readonly allTimeSummary = signal<Block<TransactionsSummary>>(untouched());

  /** Mês corrente, usado pelos blocos de orçamento e pendências. */
  readonly month = currentMonth();

  /**
   * ---- estado de "conta nova" ----
   *
   * As duas trilhas dos primeiros passos, cada uma com a sua condição. Moram
   * aqui, e não no cartão, porque o bloco de atenção e o de IA precisam da
   * mesma leitura: enquanto falta trilha, "nada pendente agora" seria mentira
   * e gerar texto de IA seria falar sobre o vazio.
   */
  readonly hasInvestment = computed(
    () => (this.summary().data?.compositionByClass ?? []).length > 0,
  );

  readonly hasEntry = computed(() => {
    const month = this.monthSummary().data;
    if (month && !isEmptySummary(month)) return true;
    const allTime = this.allTimeSummary().data;
    return !!allTime && !isEmptySummary(allTime);
  });

  /** Fontes respondidas: sem isto o cartão pisca antes de saber a resposta. */
  readonly startReady = computed(() => {
    const patrimony = this.summary();
    const month = this.monthSummary();
    const allTime = this.allTimeSummary();
    if (patrimony.loading || month.loading || allTime.loading) return false;
    return !patrimony.error && !month.error;
  });

  readonly startPending = computed(
    () => this.startReady() && !(this.hasInvestment() && this.hasEntry()),
  );

  /** Conta sem absolutamente nada: nem investimento, nem lançamento. */
  readonly empty = computed(() => this.startReady() && !this.hasInvestment() && !this.hasEntry());

  /** Nenhum bloco pronto ainda — usado só para o aviso de cold start. */
  readonly allLoading = computed(
    () =>
      this.summary().loading &&
      this.budgetList().loading &&
      this.pending().loading &&
      this.goalList().loading &&
      this.monthSummary().loading,
  );

  loadAll(): void {
    this.loadSummary();
    this.loadBudgets();
    this.loadPending();
    this.loadGoals();
    this.loadMonthSummary();
  }

  loadSummary(): void {
    fill(this.summary, this.dashboard.summary());
  }

  /**
   * Pede o texto interpretativo.
   *
   * A resposta do `ai-insights` também traz números, e eles são IGNORADOS de
   * propósito. Antes eles substituíam os da tela, para garantir que o texto
   * comentasse exatamente o que estava acima; hoje isso reintroduziria a
   * dependência que a migração desfez — os números voltariam a vir do módulo
   * condenado, e a remoção dele derrubaria a tela de novo.
   *
   * A garantia foi mantida por outro caminho: depois de gerar, os números são
   * RECARREGADOS da sua própria fonte. É uma chamada barata (~200 ms, sem
   * LLM), e ela fecha a janela em que o texto falaria de um patrimônio
   * diferente do exibido.
   */
  generateInsight(): void {
    this.insight.set({ loading: true, error: false, data: null });
    this.insights.insight().subscribe({
      next: (data) => {
        this.insight.set({ loading: false, error: false, data });
        this.refreshSummary();
      },
      error: () => this.insight.set({ loading: false, error: true, data: null }),
    });
  }

  /**
   * Recarga silenciosa dos números, usada depois de gerar o texto.
   *
   * Não passa por `loadSummary` de propósito: aquele marca `loading`, e o
   * bloco de patrimônio voltaria a "Somando seu patrimônio…" — piscada num
   * número que já está certo na tela. Falha aqui também não vira erro: o que
   * está exibido continua válido, e o texto novo não some por causa disso.
   */
  private refreshSummary(): void {
    this.dashboard.summary().subscribe({
      next: (data) => this.summary.set({ loading: false, error: false, data }),
    });
  }

  loadBudgets(): void {
    fill(this.budgetList, this.budgets.list(this.month));
  }

  loadPending(): void {
    fill(this.pending, this.transactions.list({ month: this.month, status: 'PENDING' }));
  }

  loadGoals(): void {
    fill(this.goalList, this.goals.list());
  }

  loadMonthSummary(): void {
    this.monthSummary.set({ loading: true, error: false, data: null });
    this.transactions.summary(this.month).subscribe({
      next: (data) => {
        this.monthSummary.set({ loading: false, error: false, data });
        if (isEmptySummary(data)) this.loadAllTimeSummary();
      },
      error: () => this.monthSummary.set({ loading: false, error: true, data: null }),
    });
  }

  private loadAllTimeSummary(): void {
    fill(this.allTimeSummary, this.transactions.summary());
  }
}

/** Nenhum lançamento no período — nem receita, nem despesa, nem cancelado. */
export function isEmptySummary(data: TransactionsSummary): boolean {
  return [data.income.count, data.expense.count].every(
    (count) => count.pending + count.paid + count.canceled === 0,
  );
}

/** Liga um observable a um bloco, sem que o erro escape para os vizinhos. */
function fill<T>(block: ReturnType<typeof signal<Block<T>>>, request: Observable<T>): void {
  block.set({ loading: true, error: false, data: null });
  request.subscribe({
    next: (data) => block.set({ loading: false, error: false, data }),
    error: () => block.set({ loading: false, error: true, data: null }),
  });
}
