import { Routes } from '@angular/router';

/**
 * Telas irmãs sob /lancamentos: a lista e o orçamento do mês. O mês em que o
 * usuário está viaja na query string, compartilhado pelas duas — é o mesmo
 * recorte visto de dois ângulos, e trocar de aba não pode perder o período.
 *
 * Categorias saiu daqui para Ajustes: é cadastro, não controle mensal.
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
        path: 'orcamento',
        title: 'Orçamento · Aloca',
        loadComponent: () => import('./budget/budget.component').then((m) => m.BudgetComponent),
      },
    ],
  },
];
