import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';

/**
 * Casca do rebalanceamento. Simular é a entrada padrão porque é o uso
 * recorrente — metas se definem uma vez, aporte acontece todo mês.
 */
@Component({
  selector: 'app-rebalance-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ColdStartNoticeComponent],
  template: `
    <section class="feature">
      <nav class="subnav">
        <a
          routerLink="/rebalance"
          routerLinkActive="active"
          [routerLinkActiveOptions]="{ exact: true }"
        >
          Simular aporte
        </a>
        <a routerLink="/rebalance/targets" routerLinkActive="active">Metas de alocação</a>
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
export class RebalanceLayoutComponent {}
