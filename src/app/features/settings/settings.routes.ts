import { Routes } from '@angular/router';

/** Placeholder: a feature já tem rota e lazy loading, falta o conteúdo. */
export const SETTINGS_ROUTES: Routes = [
  {
    path: '',
    title: 'Configurações · Aloca',
    data: { title: 'Configurações' },
    loadComponent: () =>
      import('../../shared/components/placeholder.component').then((m) => m.PlaceholderComponent),
  },
];
