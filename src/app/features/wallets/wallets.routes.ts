import { Routes } from '@angular/router';

/** Placeholder: a feature já tem rota e lazy loading, falta o conteúdo. */
export const WALLETS_ROUTES: Routes = [
  {
    path: '',
    title: 'Carteiras · Aloca',
    data: { title: 'Carteiras' },
    loadComponent: () =>
      import('../../shared/components/placeholder.component').then((m) => m.PlaceholderComponent),
  },
];
