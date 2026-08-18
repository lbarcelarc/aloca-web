import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';

/**
 * Casca da feature fiscal.
 *
 * O aviso de que isto é apoio, e não declaração, fica aqui: faixa fixa acima
 * de qualquer número, nas duas telas. Rodapé não serve — é justamente onde
 * ninguém lê, e este é o mal-entendido mais caro que a feature pode causar.
 */
@Component({
  selector: 'app-tax-report-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ColdStartNoticeComponent],
  template: `
    <section class="feature">
      <div class="disclaimer" role="note">
        <strong>Estimativa para conferência.</strong>
        Este relatório não substitui a apuração oficial e não gera DARF. Confira os números com seu
        contador antes de pagar qualquer coisa.
      </div>

      <nav class="subnav">
        <a
          routerLink="/tax-report"
          routerLinkActive="active"
          [routerLinkActiveOptions]="{ exact: true }"
        >
          Mensal
        </a>
        <a routerLink="/tax-report/annual" routerLinkActive="active">Anual</a>
      </nav>

      <app-cold-start-notice />

      <router-outlet />
    </section>
  `,
  styles: `
    .feature {
      padding: 1.5rem 2rem 3rem;
    }
    .disclaimer {
      margin-bottom: 1.25rem;
      padding: 0.85rem 1.1rem;
      border: 1px solid #fde68a;
      border-radius: 10px;
      background: #fffbeb;
      color: #78350f;
      font-size: 0.9375rem;
      line-height: 1.45;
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
export class TaxReportLayoutComponent {}
