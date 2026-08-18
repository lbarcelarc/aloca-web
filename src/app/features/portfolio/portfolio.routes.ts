import { Routes } from '@angular/router';

/**
 * Telas irmãs sob /portfolio: cada uma é linkável, sobrevive a F5 e carrega
 * sob demanda. Posições é a entrada padrão.
 */
export const PORTFOLIO_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./portfolio-layout.component').then((m) => m.PortfolioLayoutComponent),
    children: [
      {
        path: '',
        title: 'Posições · Aloca',
        loadComponent: () =>
          import('./positions/positions.component').then((m) => m.PositionsComponent),
      },
      {
        path: 'operations',
        title: 'Operações · Aloca',
        loadComponent: () =>
          import('./operations/operations.component').then((m) => m.OperationsComponent),
      },
      {
        path: 'operations/new',
        title: 'Registrar operação · Aloca',
        loadComponent: () =>
          import('./operations/operation-form.component').then((m) => m.OperationFormComponent),
      },
      {
        path: 'assets',
        title: 'Ativos · Aloca',
        loadComponent: () => import('./assets/assets.component').then((m) => m.AssetsComponent),
      },
      {
        path: 'custodians',
        title: 'Custodiantes · Aloca',
        loadComponent: () =>
          import('./custodians/custodians.component').then((m) => m.CustodiansComponent),
      },
    ],
  },
];
