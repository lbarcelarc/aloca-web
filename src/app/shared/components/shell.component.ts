import { ChangeDetectionStrategy, Component, ElementRef, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { AuthState } from '../../state/auth.state';
import { ButtonDirective } from '../directives/button.directive';
import { ToastHostComponent } from './toast-host.component';
import { BrandLogoComponent } from './brand-logo.component';

/** Um destino da navegação lateral. */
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
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    ButtonDirective,
    ToastHostComponent,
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
