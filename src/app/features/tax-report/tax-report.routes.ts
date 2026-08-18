import { Routes } from '@angular/router';

/**
 * Telas irmãs sob /tax-report. O mensal é a entrada padrão; o ano e o mês
 * viajam na query string, como no fluxo de caixa.
 */
export const TAX_REPORT_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./tax-report-layout.component').then((m) => m.TaxReportLayoutComponent),
    children: [
      {
        path: '',
        title: 'IR mensal · Aloca',
        loadComponent: () =>
          import('./monthly/monthly-report.component').then((m) => m.MonthlyReportComponent),
      },
      {
        path: 'annual',
        title: 'IR anual · Aloca',
        loadComponent: () =>
          import('./annual/annual-report.component').then((m) => m.AnnualReportComponent),
      },
    ],
  },
];
