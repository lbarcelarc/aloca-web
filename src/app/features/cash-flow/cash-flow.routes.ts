import { Routes } from '@angular/router';

/**
 * Telas irmãs sob /cash-flow. Transações é a entrada padrão; o mês em que o
 * usuário está viaja na query string (ver `cash-flow-layout.component.ts`).
 */
export const CASH_FLOW_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./cash-flow-layout.component').then((m) => m.CashFlowLayoutComponent),
    children: [
      {
        path: '',
        title: 'Transações · Aloca',
        loadComponent: () =>
          import('./transactions/transactions.component').then((m) => m.TransactionsComponent),
      },
      {
        path: 'budget',
        title: 'Orçamento · Aloca',
        loadComponent: () => import('./budget/budget.component').then((m) => m.BudgetComponent),
      },
      {
        path: 'categories',
        title: 'Categorias · Aloca',
        loadComponent: () =>
          import('./categories/categories.component').then((m) => m.CategoriesComponent),
      },
    ],
  },
];
