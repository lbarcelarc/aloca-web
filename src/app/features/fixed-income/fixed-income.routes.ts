import { Routes } from '@angular/router';

/** Placeholder: a feature já tem rota e lazy loading, falta o conteúdo. */
export const FIXED_INCOME_ROUTES: Routes = [
  {
    path: '',
    title: 'Renda fixa · Aloca',
    data: { title: 'Renda fixa' },
    loadComponent: () =>
      import('../../shared/components/placeholder.component').then((m) => m.PlaceholderComponent),
  },
];
