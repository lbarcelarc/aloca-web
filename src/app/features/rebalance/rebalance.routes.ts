import { Routes } from '@angular/router';

/** Placeholder: a feature já tem rota e lazy loading, falta o conteúdo. */
export const REBALANCE_ROUTES: Routes = [
  {
    path: '',
    title: 'Rebalanceamento · Aloca',
    data: { title: 'Rebalanceamento' },
    loadComponent: () =>
      import('../../shared/components/placeholder.component').then((m) => m.PlaceholderComponent),
  },
];
