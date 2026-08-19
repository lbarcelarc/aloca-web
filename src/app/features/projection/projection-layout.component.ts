import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';

/**
 * Casca da projeção. O aviso de que isto é simulação, e não previsão, fica
 * aqui: um gráfico subindo por 30 anos convida a ser lido como promessa, e o
 * lugar de desfazer isso é antes do gráfico, não depois.
 */
@Component({
  selector: 'app-projection-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ColdStartNoticeComponent],
  template: `
    <section class="feature">
      <div class="disclaimer" role="note">
        <strong>Simulação, não previsão.</strong>
        Estas telas mostram o que aconteceria <em>se</em> as premissas que você informar se
        confirmassem, todos os meses, sem exceção. O sistema não estima retorno nem volatilidade —
        esses números são seus, e o resultado vale exatamente o quanto eles valerem.
      </div>

      <nav class="subnav">
        <a
          routerLink="/projection"
          routerLinkActive="active"
          [routerLinkActiveOptions]="{ exact: true }"
        >
          Juros compostos
        </a>
        <a routerLink="/projection/monte-carlo" routerLinkActive="active">Monte Carlo</a>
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
      line-height: 1.5;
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
export class ProjectionLayoutComponent {}
