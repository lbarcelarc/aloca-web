import { Routes } from '@angular/router';

/**
 * Porta única de entrada de investimento. Existe para a pessoa não precisar
 * saber que renda variável e renda fixa são dois módulos com modelos
 * diferentes — a bifurcação pergunta em português e encaminha.
 */
export const INVESTMENTS_ROUTES: Routes = [
  {
    path: 'novo',
    title: 'Adicionar investimento · Aloca',
    loadComponent: () => import('./new-investment.component').then((m) => m.NewInvestmentComponent),
  },
];
