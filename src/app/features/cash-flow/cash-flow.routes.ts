import { Routes } from '@angular/router';

/** Placeholder: a feature já tem rota e lazy loading, falta o conteúdo. */
export const CASH_FLOW_ROUTES: Routes = [
  {
    path: '',
    title: 'Fluxo de caixa · Aloca',
    data: { title: 'Fluxo de caixa' },
    loadComponent: () =>
      import('../../shared/components/placeholder.component').then((m) => m.PlaceholderComponent),
  },
];
