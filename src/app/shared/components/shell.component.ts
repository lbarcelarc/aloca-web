import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { AuthState } from '../../state/auth.state';
import { QuickAddState } from '../../state/quick-add.state';
import { ButtonDirective } from '../directives/button.directive';
import { ToastHostComponent } from './toast-host.component';
import { UpdateBannerComponent } from './update-banner.component';
import { BrandLogoComponent } from './brand-logo.component';

/**
 * O lançamento rápido só faz sentido onde lançar é a ação óbvia. Fora daqui,
 * cada tela já tem a própria ação principal no cabeçalho.
 */
function quickAddApplies(url: string): boolean {
  const path = url.split('?')[0];
  return path === '/inicio' || path === '/lancamentos';
}

/** Um destino da navegação, na lateral e na barra inferior. */
interface NavItem {
  path: string;
  label: string;
  /** Só a Início: as demais ficam marcadas também nas sub-rotas. */
  exact?: boolean;
}

/**
 * Casca das rotas autenticadas.
 *
 * A navegação tem quatro destinos, e a lista é a arquitetura de informação do
 * produto: Início (quanto eu tenho), Lançamentos (o que entra e sai),
 * Investimentos (onde o dinheiro está) e Fiscal (quanto devo).
 *
 * Ajustes NÃO está aqui — perfil e os cadastros de apoio moram na engrenagem
 * do cabeçalho. Ninguém abre o app para gerenciar corretora, e enquanto isso
 * era item de menu, disputava atenção com as telas de uso diário.
 *
 * A MESMA LISTA SERVE AS DUAS FORMAS: lateral fixa a partir de 900px, barra
 * inferior abaixo disso. A gaveta que existia no mobile saiu junto — com
 * quatro destinos sempre visíveis, o botão ☰, o véu, o `inert` e a armadilha
 * de foco deixaram de ter função. Menos código e um toque a menos para
 * chegar em qualquer lugar.
 */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    ButtonDirective,
    ToastHostComponent,
    UpdateBannerComponent,
    BrandLogoComponent,
  ],
})
export class ShellComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly state = inject(AuthState);
  protected readonly theme = inject(ThemeService);

  /**
   * Quatro destinos, sem agrupamento. Os grupos ("Dia a dia", "Investimentos",
   * "Planejamento", "Impostos") existiam para dar ordem a nove itens; com
   * quatro, o rótulo do grupo passou a repetir o do item — "Investimentos"
   * dentro de "Investimentos" — e virou ruído.
   *
   * Só a Início é `exact`: as outras precisam continuar marcadas nas
   * sub-rotas (o ledger dentro de Investimentos, o orçamento dentro de
   * Lançamentos), senão o menu apaga a origem justamente quando se está
   * fundo dentro dela.
   */
  protected readonly items: NavItem[] = [
    { path: '/inicio', label: 'Início', exact: true },
    { path: '/lancamentos', label: 'Lançamentos' },
    { path: '/investimentos', label: 'Investimentos' },
    { path: '/fiscal', label: 'Fiscal' },
  ];

  /**
   * Onde o botão flutuante de lançamento rápido aparece: só na Início e em
   * Lançamentos, e só no mobile (o corte é do CSS).
   *
   * Não é em toda tela de propósito. Em Investimentos o "Adicionar
   * investimento" já mora no cabeçalho da casca, e dois flutuantes
   * disputando o mesmo canto viram ruído; no Fiscal e em Ajustes não existe
   * ação de lançar.
   */
  private readonly quickAdd = inject(QuickAddState);

  /**
   * A rota diz ONDE o botão cabe; a tela diz se ele SOBRA ali agora. As duas
   * condições, e não só a primeira — ver `QuickAddState`.
   */
  protected readonly showQuickAdd = computed(
    () => this.quickAddRoute() && !this.quickAdd.isSuppressed(),
  );

  private readonly quickAddRoute = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => quickAddApplies(event.urlAfterRedirects)),
    ),
    { initialValue: quickAddApplies(this.router.url) },
  );

  protected logout(): void {
    this.auth.logout();
  }
}
