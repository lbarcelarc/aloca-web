import { Routes } from '@angular/router';

/** Placeholder: a feature já tem rota e lazy loading, falta o conteúdo. */
export const PROJECTION_ROUTES: Routes = [
  {
    path: '',
    title: 'Projeção · Aloca',
    data: { title: 'Projeção' },
    loadComponent: () =>
      import('../../shared/components/placeholder.component').then((m) => m.PlaceholderComponent),
  },
];
