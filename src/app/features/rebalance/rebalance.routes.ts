import { Routes } from '@angular/router';

/** Telas irmãs: simular (padrão) e metas de alocação. */
export const REBALANCE_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./rebalance-layout.component').then((m) => m.RebalanceLayoutComponent),
    children: [
      {
        path: '',
        title: 'Simular aporte · Aloca',
        loadComponent: () =>
          import('./simulate/simulate.component').then((m) => m.SimulateComponent),
      },
      {
        path: 'targets',
        title: 'Metas de alocação · Aloca',
        loadComponent: () => import('./targets/targets.component').then((m) => m.TargetsComponent),
      },
    ],
  },
];
