import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';

/**
 * Casca da feature: sub-navegação fixa entre posições, operações e os dois
 * cadastros. São rotas irmãs, não abas em memória — cada tela é linkável,
 * sobrevive a F5 e vira um chunk próprio.
 */
@Component({
  selector: 'app-portfolio-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ColdStartNoticeComponent],
  template: `
    <section class="feature">
      <nav class="subnav">
        <a
          routerLink="/portfolio"
          routerLinkActive="active"
          [routerLinkActiveOptions]="{ exact: true }"
        >
          Posições
        </a>
        <a routerLink="/portfolio/operations" routerLinkActive="active">Operações</a>
        <a routerLink="/portfolio/assets" routerLinkActive="active">Ativos</a>
        <a routerLink="/portfolio/custodians" routerLinkActive="active">Custodiantes</a>
      </nav>

      <app-cold-start-notice />

      <router-outlet />
    </section>
  `,
  styles: `
    .feature {
      padding: 1.5rem 2rem 3rem;
    }
    .subnav {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
      margin-bottom: 1.5rem;
      border-bottom: 1px solid #e5e7eb;
    }
    .subnav a {
      padding: 0.6rem 0.9rem;
      color: #4b5563;
      text-decoration: none;
      border-bottom: 2px solid transparent;
      font-size: 0.9375rem;
    }
    .subnav a.active {
      color: #1d4ed8;
      border-bottom-color: #1d4ed8;
      font-weight: 600;
    }
  `,
})
export class PortfolioLayoutComponent {}
