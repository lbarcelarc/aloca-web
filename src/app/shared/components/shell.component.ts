import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { AuthState } from '../../state/auth.state';

/** Layout das rotas autenticadas: cabeçalho, navegação e saída. */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header class="shell-header">
      <a class="brand" routerLink="/dashboard">Aloca</a>
      <nav>
        @for (item of navigation; track item.path) {
          <a [routerLink]="item.path" routerLinkActive="active">{{ item.label }}</a>
        }
      </nav>
      <div class="account">
        <span>{{ state.displayName() }}</span>
        <button type="button" (click)="logout()">Sair</button>
      </div>
    </header>

    <router-outlet />
  `,
  styles: `
    .shell-header {
      display: flex;
      align-items: center;
      gap: 1.5rem;
      flex-wrap: wrap;
      padding: 0.75rem 1.5rem;
      border-bottom: 1px solid #e5e7eb;
      background: #fff;
    }
    .brand {
      font-weight: 700;
      font-size: 1.125rem;
      color: #111827;
      text-decoration: none;
    }
    nav {
      display: flex;
      gap: 1rem;
      flex-wrap: wrap;
      font-size: 0.875rem;
    }
    nav a {
      color: #4b5563;
      text-decoration: none;
    }
    nav a.active {
      color: #1d4ed8;
      font-weight: 600;
    }
    .account {
      margin-left: auto;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      font-size: 0.875rem;
    }
    .account button {
      padding: 0.35rem 0.85rem;
      border: 1px solid #d1d5db;
      border-radius: 6px;
      background: #fff;
      cursor: pointer;
    }
  `,
})
export class ShellComponent {
  private readonly auth = inject(AuthService);
  protected readonly state = inject(AuthState);

  protected readonly navigation = [
    { path: '/dashboard', label: 'Dashboard' },
    { path: '/cash-flow', label: 'Fluxo de caixa' },
    { path: '/portfolio', label: 'Carteira' },
    { path: '/fixed-income', label: 'Renda fixa' },
    { path: '/wallets', label: 'Carteiras' },
    { path: '/goals', label: 'Metas' },
    { path: '/tax-report', label: 'IR' },
    { path: '/rebalance', label: 'Rebalanceamento' },
    { path: '/projection', label: 'Projeção' },
    { path: '/settings', label: 'Configurações' },
  ];

  protected logout(): void {
    this.auth.logout();
  }
}
