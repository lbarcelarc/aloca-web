import { Routes } from '@angular/router';

/** Placeholder: a feature já tem rota e lazy loading, falta o conteúdo. */
export const TAX_REPORT_ROUTES: Routes = [
  {
    path: '',
    title: 'Apuração de IR · Aloca',
    data: { title: 'Apuração de IR' },
    loadComponent: () =>
      import('../../shared/components/placeholder.component').then((m) => m.PlaceholderComponent),
  },
];
