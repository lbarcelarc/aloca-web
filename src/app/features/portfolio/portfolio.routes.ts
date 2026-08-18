import { Routes } from '@angular/router';

/** Placeholder: a feature já tem rota e lazy loading, falta o conteúdo. */
export const PORTFOLIO_ROUTES: Routes = [
  {
    path: '',
    title: 'Carteira · Aloca',
    data: { title: 'Carteira' },
    loadComponent: () =>
      import('../../shared/components/placeholder.component').then((m) => m.PlaceholderComponent),
  },
];
