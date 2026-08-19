import { Routes } from '@angular/router';

export const SETTINGS_ROUTES: Routes = [
  {
    path: '',
    title: 'Configurações · Aloca',
    loadComponent: () => import('./settings.component').then((m) => m.SettingsComponent),
  },
];
