import { Routes } from '@angular/router';

/** Placeholder: a feature já tem rota e lazy loading, falta o conteúdo. */
export const GOALS_ROUTES: Routes = [
  {
    path: '',
    title: 'Metas · Aloca',
    data: { title: 'Metas' },
    loadComponent: () =>
      import('../../shared/components/placeholder.component').then((m) => m.PlaceholderComponent),
  },
];
