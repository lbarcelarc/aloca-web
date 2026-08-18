import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';
import { safeMonth } from '../../shared/format/month';

/**
 * Casca da feature: telas irmãs de transações, orçamento e categorias, como no
 * portfolio — cada uma linkável, sobrevive a F5 e vira um chunk próprio.
 *
 * A diferença é o mês: transações e orçamento são duas visões do **mesmo** mês,
 * então ele é estado da feature e não da tela. Fica em `?month=YYYY-MM` (a
 * query string é global na rota) e os links da sub-navegação o carregam, de
 * modo que trocar de aba não perde o mês em que o usuário estava. Categorias
 * não usa o mês, mas também o preserva para a volta.
 */
@Component({
  selector: 'app-cash-flow-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ColdStartNoticeComponent],
  template: `
    <section class="feature">
      <nav class="subnav">
        <a
          routerLink="/cash-flow"
          [queryParams]="{ month: month() }"
          routerLinkActive="active"
          [routerLinkActiveOptions]="{ exact: true }"
        >
          Transações
        </a>
        <a
          routerLink="/cash-flow/budget"
          [queryParams]="{ month: month() }"
          routerLinkActive="active"
        >
          Orçamento
        </a>
        <a
          routerLink="/cash-flow/categories"
          [queryParams]="{ month: month() }"
          routerLinkActive="active"
        >
          Categorias
        </a>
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
export class CashFlowLayoutComponent {
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap);
  protected readonly month = computed(() => safeMonth(this.params()?.get('month')));
}
