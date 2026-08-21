import { Routes } from '@angular/router';

/**
 * Telas irmãs sob /ajustes: perfil e os cadastros de apoio (categorias,
 * corretoras, ativos), que saíram da navegação principal.
 */
export const SETTINGS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./settings-layout.component').then((m) => m.SettingsLayoutComponent),
    children: [
      {
        path: '',
        title: 'Ajustes · Aloca',
        loadComponent: () => import('./settings.component').then((m) => m.SettingsComponent),
      },
      {
        path: 'contas',
        title: 'Contas · Aloca',
        loadComponent: () =>
          import('./accounts/accounts.component').then((m) => m.AccountsComponent),
      },
      {
        path: 'categorias',
        title: 'Categorias · Aloca',
        loadComponent: () =>
          import('./categories/categories.component').then((m) => m.CategoriesComponent),
      },
      {
        path: 'corretoras',
        title: 'Corretoras · Aloca',
        loadComponent: () =>
          import('./custodians/custodians.component').then((m) => m.CustodiansComponent),
      },
      {
        path: 'ativos',
        title: 'Ativos · Aloca',
        loadComponent: () => import('./assets/assets.component').then((m) => m.AssetsComponent),
      },
    ],
  },
];
