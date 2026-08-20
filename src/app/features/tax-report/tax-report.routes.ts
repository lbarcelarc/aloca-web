import { Routes } from '@angular/router';

/** Uma tela só: o recorte (mês ou ano) vive na query string, não na rota. */
export const TAX_REPORT_ROUTES: Routes = [
  {
    path: '',
    title: 'Fiscal · Aloca',
    loadComponent: () => import('./fiscal.component').then((m) => m.FiscalComponent),
  },
];
