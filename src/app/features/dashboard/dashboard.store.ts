import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { Budget, TransactionsSummary } from '../../core/models/cash-flow.models';
import { DashboardSummary } from '../../core/models/dashboard.models';
import { Transaction } from '../../core/models/cash-flow.models';
import { AccountsSummary } from '../../core/models/account.models';
import { AccountsService } from '../../core/services/accounts.service';
import { BudgetsService } from '../../core/services/budgets.service';
import { TransactionsService } from '../../core/services/transactions.service';
import { currentMonth } from '../../shared/format/month';
import { DashboardService } from './services/dashboard.service';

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
 */
@Injectable()
export class DashboardStore {
  private readonly dashboard = inject(DashboardService);
  private readonly budgets = inject(BudgetsService);
  private readonly transactions = inject(TransactionsService);
  private readonly accounts = inject(AccountsService);

  readonly summary = signal<Block<DashboardSummary>>(idle());
  /**
   * Saldo em conta, de `GET /accounts/summary`. Fonte SEPARADA do
   * `/dashboard/summary`, e composta aqui: são dois números de naturezas
   * diferentes — caixa e patrimônio investido — e a Início mostra os dois sem
   * somá-los, porque somar dinheiro parado com posição a custo não responde
   * pergunta nenhuma.
   */
  readonly balance = signal<Block<AccountsSummary>>(idle());
  readonly budgetList = signal<Block<Budget[]>>(idle());
  readonly pending = signal<Block<Transaction[]>>(idle());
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
   * aqui, e não no cartão, porque o bloco de atenção precisa da mesma
   * leitura: enquanto falta trilha, "nada pendente agora" seria mentira.
   */
  readonly hasInvestment = computed(
    () => (this.summary().data?.compositionByClass ?? []).length > 0,
  );

  /**
   * Sem conta cadastrada não se lança nada: a conta é obrigatória no
   * lançamento e a API recusa sem ela. É o primeiro passo do fluxo de caixa,
   * antes de "lançar a primeira despesa".
   */
  readonly hasAccount = computed(() => (this.balance().data?.accountCount ?? 0) > 0);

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
    const balance = this.balance();
    if (patrimony.loading || month.loading || allTime.loading || balance.loading) return false;
    return !patrimony.error && !month.error && !balance.error;
  });

  readonly startPending = computed(
    () => this.startReady() && !(this.hasInvestment() && this.hasEntry() && this.hasAccount()),
  );

  /** Conta sem absolutamente nada: nem investimento, nem lançamento, nem conta. */
  readonly empty = computed(
    () => this.startReady() && !this.hasInvestment() && !this.hasEntry() && !this.hasAccount(),
  );

  /** Nenhum bloco pronto ainda — usado só para o aviso de cold start. */
  readonly allLoading = computed(
    () =>
      this.summary().loading &&
      this.budgetList().loading &&
      this.pending().loading &&
      this.balance().loading &&
      this.monthSummary().loading,
  );

  loadAll(): void {
    this.loadSummary();
    this.loadBudgets();
    this.loadPending();
    this.loadBalance();
    this.loadMonthSummary();
  }

  loadSummary(): void {
    fill(this.summary, this.dashboard.summary());
  }

  loadBudgets(): void {
    fill(this.budgetList, this.budgets.list(this.month));
  }

  loadPending(): void {
    fill(this.pending, this.transactions.list({ month: this.month, status: 'PENDING' }));
  }

  loadBalance(): void {
    fill(this.balance, this.accounts.summary());
  }

  loadMonthSummary(): void {
    this.monthSummary.set({ loading: true, error: false, data: null });
    this.transactions.summary({ month: this.month }).subscribe({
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
