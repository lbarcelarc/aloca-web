import { Routes } from '@angular/router';

/** Telas irmãs: juros compostos (padrão) e Monte Carlo. */
export const PROJECTION_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./projection-layout.component').then((m) => m.ProjectionLayoutComponent),
    children: [
      {
        path: '',
        title: 'Projeção · Aloca',
        loadComponent: () =>
          import('./compound/compound.component').then((m) => m.CompoundComponent),
      },
      {
        path: 'monte-carlo',
        title: 'Monte Carlo · Aloca',
        loadComponent: () =>
          import('./monte-carlo/monte-carlo.component').then((m) => m.MonteCarloComponent),
      },
    ],
  },
];
