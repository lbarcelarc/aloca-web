import { Routes } from '@angular/router';

/**
 * Rota própria, não tela irmã da carteira: aqui não há quantidade nem preço
 * médio — a aplicação é indivisível e o "preço" é uma taxa contratada.
 */
export const FIXED_INCOME_ROUTES: Routes = [
  {
    path: '',
    title: 'Renda fixa · Aloca',
    loadComponent: () => import('./applications.component').then((m) => m.ApplicationsComponent),
  },
];
