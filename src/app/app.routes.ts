import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/guards/auth.guard';
import { AUTH_ROUTES } from './features/auth/auth.routes';

/** Uma feature por chunk: tudo entra por `loadChildren`/`loadComponent`. */
export const routes: Routes = [
  ...AUTH_ROUTES.map((route) => ({ ...route, canActivate: [guestGuard] })),
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./shared/components/shell.component').then((m) => m.ShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadChildren: () =>
          import('./features/dashboard/dashboard.routes').then((m) => m.DASHBOARD_ROUTES),
      },
      {
        path: 'cash-flow',
        loadChildren: () =>
          import('./features/cash-flow/cash-flow.routes').then((m) => m.CASH_FLOW_ROUTES),
      },
      {
        path: 'portfolio',
        loadChildren: () =>
          import('./features/portfolio/portfolio.routes').then((m) => m.PORTFOLIO_ROUTES),
      },
      {
        path: 'investimentos',
        loadChildren: () =>
          import('./features/investments/investments.routes').then((m) => m.INVESTMENTS_ROUTES),
      },
      {
        path: 'fixed-income',
        loadChildren: () =>
          import('./features/fixed-income/fixed-income.routes').then((m) => m.FIXED_INCOME_ROUTES),
      },
      {
        path: 'tax-report',
        loadChildren: () =>
          import('./features/tax-report/tax-report.routes').then((m) => m.TAX_REPORT_ROUTES),
      },
      {
        path: 'projection',
        loadChildren: () =>
          import('./features/projection/projection.routes').then((m) => m.PROJECTION_ROUTES),
      },
      {
        path: 'ajustes',
        loadChildren: () =>
          import('./features/settings/settings.routes').then((m) => m.SETTINGS_ROUTES),
      },

      /**
       * Rotas antigas. Cada uma aponta para a sucessora, não para a Início:
       * um favorito de `/settings` cair na primeira tela seria perda
       * gratuita. Só o que não tem sucessora nenhuma — as rotas das features
       * removidas no Bloco 1 — cai no `**` lá embaixo.
       *
       * `redirectTo` preserva a query string sozinho; o que ele não preserva
       * é parâmetro de rota, e não há nenhum aqui.
       */
      { path: 'settings', redirectTo: 'ajustes' },
      { path: 'cash-flow/categories', redirectTo: 'ajustes/categorias' },
      { path: 'portfolio/assets', redirectTo: 'ajustes/ativos' },
      { path: 'portfolio/custodians', redirectTo: 'ajustes/corretoras' },
    ],
  },
  { path: '**', redirectTo: '' },
];
