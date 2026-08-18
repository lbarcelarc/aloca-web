import { Routes } from '@angular/router';

export const AUTH_ROUTES: Routes = [
  {
    path: 'login',
    title: 'Entrar · Aloca',
    loadComponent: () => import('./login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    title: 'Criar conta · Aloca',
    loadComponent: () => import('./register.component').then((m) => m.RegisterComponent),
  },
];
