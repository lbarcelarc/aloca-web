import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/guards/auth.guard';
import { AUTH_ROUTES } from './features/auth/auth.routes';

/** Uma feature por chunk: tudo entra por `loadChildren`/`loadComponent`. */
export const routes: Routes = [
  ...AUTH_ROUTES.map((route) => ({ ...route, canActivate: [guestGuard] })),
  /**
   * O RECIBO DA CONTA EXCLUÍDA — fora da casca e SEM `authGuard`, de propósito.
   *
   * A sessão é encerrada no instante em que a exclusão responde (o que foi
   * medido está em `AuthService.deleteAccount`), então exigir sessão aqui seria
   * exigir exatamente o que acabou de deixar de existir: o recibo nunca
   * apareceria. Também não leva `guestGuard`, que manda quem está logado para a
   * Início — aqui ninguém está logado, e o guard só atrapalharia se um dia
   * alguém abrisse a rota com sessão viva.
   *
   * Sem recibo em memória a tela não afirma nada: ela diz que não tem o que
   * mostrar. Redirecionar para o login seria mais "limpo" e apagaria o recibo
   * de quem chegou aqui por uma navegação a mais.
   */
  {
    path: 'conta-excluida',
    title: 'Conta excluída · Aloca',
    loadComponent: () =>
      import('./features/settings/account-deleted/account-deleted.component').then(
        (m) => m.AccountDeletedComponent,
      ),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./shared/components/shell.component').then((m) => m.ShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'inicio' },
      {
        path: 'inicio',
        loadChildren: () =>
          import('./features/dashboard/dashboard.routes').then((m) => m.DASHBOARD_ROUTES),
      },
      {
        path: 'lancamentos',
        loadChildren: () =>
          import('./features/cash-flow/cash-flow.routes').then((m) => m.CASH_FLOW_ROUTES),
      },
      {
        path: 'faturas',
        title: 'Faturas · Aloca',
        loadComponent: () =>
          import('./features/cash-flow/invoices/invoices.component').then(
            (m) => m.InvoicesComponent,
          ),
      },
      {
        path: 'investimentos',
        loadChildren: () =>
          import('./features/investments/investments.routes').then((m) => m.INVESTMENTS_ROUTES),
      },
      {
        path: 'fiscal',
        loadChildren: () =>
          import('./features/tax-report/tax-report.routes').then((m) => m.TAX_REPORT_ROUTES),
      },
      {
        path: 'ajustes',
        loadChildren: () =>
          import('./features/settings/settings.routes').then((m) => m.SETTINGS_ROUTES),
      },

      /** Redirecionamento de compatibilidade: faturas agora é destino raiz */
      { path: 'lancamentos/faturas', redirectTo: 'faturas' },

      /**
       * Rotas antigas. Cada uma aponta para a SUCESSORA, não para a Início:
       * um favorito de `/settings` cair na primeira tela seria perda
       * gratuita. Só o que não tem sucessora nenhuma — as rotas das features
       * removidas nos grupos anteriores do Bloco 1 — cai no `**` lá embaixo.
       *
       * A ORDEM AQUI É OBRIGATÓRIA, não estética. `redirectTo` casa por
       * PREFIXO por padrão: sem `pathMatch: 'full'`, a entrada de `portfolio`
       * também casaria `/portfolio/operations` e redirigiria para
       * `investimentos/operations` — o resto do caminho é reaproveitado como
       * está, e "operations" não existe em português. Por isso as filhas vêm
       * primeiro e as raízes casam exato.
       *
       * A query string é preservada pelo próprio router; o que ele não
       * preserva é parâmetro de rota, e não há nenhum aqui.
       */
      { path: 'portfolio/operations/new', redirectTo: 'investimentos/operacoes/nova' },
      { path: 'portfolio/operations', redirectTo: 'investimentos/operacoes' },
      { path: 'portfolio/assets', redirectTo: 'ajustes/ativos' },
      { path: 'portfolio/custodians', redirectTo: 'ajustes/corretoras' },
      { path: 'portfolio', pathMatch: 'full', redirectTo: 'investimentos' },

      { path: 'cash-flow/budget', redirectTo: 'lancamentos/orcamento' },
      { path: 'cash-flow/categories', redirectTo: 'ajustes/categorias' },
      { path: 'cash-flow', pathMatch: 'full', redirectTo: 'lancamentos' },

      { path: 'tax-report/annual', redirectTo: 'fiscal' },
      { path: 'tax-report', pathMatch: 'full', redirectTo: 'fiscal' },

      { path: 'fixed-income', redirectTo: 'investimentos/renda-fixa' },
      { path: 'projection', redirectTo: 'investimentos' },
      { path: 'dashboard', redirectTo: 'inicio' },
      { path: 'settings', redirectTo: 'ajustes' },
    ],
  },
  { path: '**', redirectTo: '' },
];
