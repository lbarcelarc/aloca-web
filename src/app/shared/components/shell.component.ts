import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { AuthState } from '../../state/auth.state';
import { ButtonDirective } from '../directives/button.directive';
import { ToastHostComponent } from './toast-host.component';

/** Um grupo da navegação lateral. */
interface NavGroup {
  label: string;
  items: { path: string; label: string }[];
}

/**
 * Casca das rotas autenticadas.
 *
 * A navegação é agrupada por momento de uso, não por módulo do código: o que
 * se olha todo dia (fluxo de caixa) fica separado do que se olha ao aportar
 * (investimentos), do que se olha para decidir (planejamento) e do que se
 * olha uma vez por ano (impostos).
 *
 * O portfolio aparece como "Ativos e operações", e não "Carteira": o menu
 * tinha "Carteira" e "Carteiras" a uma letra de distância significando coisas
 * diferentes — carteira de investimentos e pote de patrimônio. O rótulo agora
 * diz o que a tela tem; as rotas não mudaram.
 */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
  host: {
    '(document:keydown.escape)': 'onEscape()',
    '(window:resize)': 'onResize()',
  },
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ButtonDirective, ToastHostComponent],
})
export class ShellComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly state = inject(AuthState);
  protected readonly theme = inject(ThemeService);

  protected readonly overview = { path: '/dashboard', label: 'Visão geral' };

  protected readonly groups: NavGroup[] = [
    { label: 'Dia a dia', items: [{ path: '/cash-flow', label: 'Fluxo de caixa' }] },
    {
      label: 'Investimentos',
      items: [
        { path: '/portfolio', label: 'Ativos e operações' },
        { path: '/fixed-income', label: 'Renda fixa' },
        { path: '/wallets', label: 'Carteiras' },
      ],
    },
    {
      label: 'Planejamento',
      items: [
        { path: '/goals', label: 'Metas' },
        { path: '/rebalance', label: 'Rebalanceamento' },
        { path: '/projection', label: 'Projeção' },
      ],
    },
    { label: 'Impostos', items: [{ path: '/tax-report', label: 'IR' }] },
    { label: 'Conta', items: [{ path: '/settings', label: 'Configurações' }] },
  ];

  /** Gaveta do mobile. Fechada por padrão; a lateral fixa aparece a partir de 900px. */
  protected readonly drawerOpen = signal(false);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    // Navegar fecha a gaveta: deixá-la aberta cobrindo a tela nova é o erro
    // clássico de menu em telefone.
    this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => this.drawerOpen.set(false));
  }

  /**
   * Abrir a gaveta torna o conteúdo atrás INERTE, e o foco vai para o
   * primeiro item do menu; fechar devolve o foco ao botão que abriu.
   *
   * Sem isso, o Tab atravessa o véu e passeia pelos 11 elementos focáveis da
   * página de trás — o mesmo problema que o modal já resolvia, e que a gaveta
   * tinha ficado sem (visto na passada visual da Fase 1).
   */
  protected toggleDrawer(): void {
    const abrindo = !this.drawerOpen();
    this.drawerOpen.set(abrindo);

    // `setTimeout(0)` e não `queueMicrotask`: o microtask roda antes de o
    // Angular aplicar o novo estado, e o foco chegava no elemento errado.
    setTimeout(() => {
      const alvo = abrindo ? '.sidebar .nav-item' : '.drawer-toggle';
      this.host.nativeElement.querySelector<HTMLElement>(alvo)?.focus();
    });
  }

  /** Escape fecha, como no modal. */
  protected onEscape(): void {
    if (this.drawerOpen()) this.toggleDrawer();
  }

  /**
   * Passar do corte com a gaveta aberta deixaria o conteúdo inerte para
   * sempre, já que o botão de fechar some acima de 900px.
   */
  protected onResize(): void {
    if (this.drawerOpen() && window.innerWidth >= 900) {
      this.drawerOpen.set(false);
    }
  }

  protected logout(): void {
    this.auth.logout();
  }
}
