import { Routes } from '@angular/router';

export const DASHBOARD_ROUTES: Routes = [
  {
    path: '',
    title: 'Dashboard · Aloca',
    loadComponent: () => import('./dashboard.component').then((m) => m.DashboardComponent),
  },
];
