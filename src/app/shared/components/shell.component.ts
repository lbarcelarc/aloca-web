import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { AuthState } from '../../state/auth.state';

/** Layout das rotas autenticadas: cabeçalho, navegação e saída. */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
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
