import { Routes } from '@angular/router';

/**
 * Investimentos: duas abas (variável e renda fixa), o ledger por baixo e a
 * porta única de entrada.
 *
 * `novo` vem ANTES da rota de caminho vazio de propósito: a casca com abas
 * casa com prefixo vazio, e a porta única é tela inteira, sem abas nem
 * projeção — ela existe para quem ainda não sabe onde o que tem cabe.
 *
 * As telas continuam morando nos módulos delas (`portfolio/`, `fixed-income/`,
 * `projection/`): o que se unificou é a navegação, não os modelos.
 */
export const INVESTMENTS_ROUTES: Routes = [
  {
    path: 'novo',
    title: 'Adicionar investimento · Aloca',
    loadComponent: () => import('./new-investment.component').then((m) => m.NewInvestmentComponent),
  },
  {
    /**
     * Importação é AÇÃO PONTUAL em página inteira, como a porta única — não
     * aba, porque aba sugere lugar de visita, e não Ajustes, porque não é
     * cadastro. Fica aqui por ser sobre investimento, e fora das abas porque
     * ocupa a tela toda enquanto se confere.
     */
    path: 'importar',
    title: 'Importar negócios · Aloca',
    loadComponent: () => import('./import/import.component').then((m) => m.ImportComponent),
  },
  {
    path: '',
    loadComponent: () =>
      import('./investments-layout.component').then((m) => m.InvestmentsLayoutComponent),
    children: [
      {
        path: '',
        title: 'Investimentos · Aloca',
        loadComponent: () =>
          import('../portfolio/positions/positions.component').then((m) => m.PositionsComponent),
      },
      {
        path: 'renda-fixa',
        title: 'Renda fixa · Aloca',
        loadComponent: () =>
          import('../fixed-income/applications.component').then((m) => m.ApplicationsComponent),
      },
      {
        path: 'operacoes',
        title: 'Operações · Aloca',
        loadComponent: () =>
          import('../portfolio/operations/operations.component').then((m) => m.OperationsComponent),
      },
      {
        path: 'operacoes/nova',
        title: 'Registrar operação · Aloca',
        loadComponent: () =>
          import('../portfolio/operations/operation-form.component').then(
            (m) => m.OperationFormComponent,
          ),
      },
    ],
  },
];
