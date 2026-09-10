import { Routes } from '@angular/router';

/**
 * Telas irmãs sob /lancamentos: a lista, as regras recorrentes e o orçamento
 * do mês. O mês em que o usuário está viaja na query string — é o mesmo
 * recorte visto de ângulos diferentes, e trocar de aba não pode perder o
 * período.
 *
 * **Recorrentes NÃO é mensal**, e mesmo assim preserva o mês: a regra vale
 * para sempre, mas quem vem de um mês específico volta para ele. Mesma
 * escolha que Categorias fazia antes de sair para Ajustes.
 *
 * Por que ela mora aqui e não em Ajustes: a regra não é cadastro de apoio —
 * ela PRODUZ lançamento, e quem a cria está no mesmo lugar em que lança.
 */
export const CASH_FLOW_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./cash-flow-layout.component').then((m) => m.CashFlowLayoutComponent),
    children: [
      {
        path: '',
        title: 'Lançamentos · Aloca',
        loadComponent: () =>
          import('./transactions/transactions.component').then((m) => m.TransactionsComponent),
      },
      {
        path: 'recorrentes',
        title: 'Recorrentes · Aloca',
        loadComponent: () =>
          import('./recurrences/recurrences.component').then((m) => m.RecurrencesComponent),
      },
      {
        path: 'orcamento',
        title: 'Orçamento · Aloca',
        loadComponent: () => import('./budget/budget.component').then((m) => m.BudgetComponent),
      },
    ],
  },
];
