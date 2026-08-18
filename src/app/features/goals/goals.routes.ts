import { Routes } from '@angular/router';

/** Tela única: a lista com o progresso, e os formulários em modal. */
export const GOALS_ROUTES: Routes = [
  {
    path: '',
    title: 'Metas · Aloca',
    loadComponent: () => import('./goals.component').then((m) => m.GoalsComponent),
  },
];
