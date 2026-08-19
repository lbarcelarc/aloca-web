import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { Budget } from '../../core/models/cash-flow.models';
import { InsightsSummary } from '../../core/models/dashboard.models';
import { Goal } from '../../core/models/goal.models';
import { Transaction } from '../../core/models/cash-flow.models';
import { BudgetsService } from '../../core/services/budgets.service';
import { GoalsService } from '../../core/services/goals.service';
import { TransactionsService } from '../../core/services/transactions.service';
import { currentMonth } from '../../shared/format/month';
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

/**
 * Estado do dashboard, uma fatia por fonte.
 *
 * As quatro chamadas saem **em paralelo e independentes** — nada de
 * `forkJoin`. É a primeira tela da sessão, então provavelmente pega o cold
 * start do Render (até ~50 s), e o resumo com IA custa mais que os outros
 * (0,8–1,5 s contra ~200 ms). Amarrar tudo num único observable faria o bloco
 * mais lento decidir quando a tela aparece, e uma falha isolada apagaria
 * blocos que já teriam dado certo.
 *
 * Cada bloco expõe `loading`, `error` e `data`, e cada um pode ser recarregado
 * sozinho pelo botão de "tentar de novo" da sua área.
 */
@Injectable()
export class DashboardStore {
  private readonly insights = inject(InsightsService);
  private readonly budgets = inject(BudgetsService);
  private readonly transactions = inject(TransactionsService);
  private readonly goals = inject(GoalsService);

  readonly summary = signal<Block<InsightsSummary>>(idle());
  readonly budgetList = signal<Block<Budget[]>>(idle());
  readonly pending = signal<Block<Transaction[]>>(idle());
  readonly goalList = signal<Block<Goal[]>>(idle());

  /** Mês corrente, usado pelos blocos de orçamento e pendências. */
  readonly month = currentMonth();

  /** Nenhum bloco pronto ainda — usado só para o aviso de cold start. */
  readonly allLoading = computed(
    () =>
      this.summary().loading &&
      this.budgetList().loading &&
      this.pending().loading &&
      this.goalList().loading,
  );

  loadAll(): void {
    this.loadSummary();
    this.loadBudgets();
    this.loadPending();
    this.loadGoals();
  }

  loadSummary(): void {
    fill(this.summary, this.insights.summary());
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
}

/** Liga um observable a um bloco, sem que o erro escape para os vizinhos. */
function fill<T>(block: ReturnType<typeof signal<Block<T>>>, request: Observable<T>): void {
  block.set({ loading: true, error: false, data: null });
  request.subscribe({
    next: (data) => block.set({ loading: false, error: false, data }),
    error: () => block.set({ loading: false, error: true, data: null }),
  });
}
