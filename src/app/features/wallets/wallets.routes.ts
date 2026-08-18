import { Routes } from '@angular/router';

/** Lista e conteúdo: as duas linkáveis, cada uma no seu chunk. */
export const WALLETS_ROUTES: Routes = [
  {
    path: '',
    title: 'Carteiras · Aloca',
    loadComponent: () => import('./wallets.component').then((m) => m.WalletsComponent),
  },
  {
    path: ':id',
    title: 'Conteúdo da carteira · Aloca',
    loadComponent: () => import('./wallet-detail.component').then((m) => m.WalletDetailComponent),
  },
];
