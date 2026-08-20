import { Routes } from '@angular/router';

/** Uma tela só: juros compostos. O Monte Carlo foi removido do produto. */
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
    ],
  },
];
