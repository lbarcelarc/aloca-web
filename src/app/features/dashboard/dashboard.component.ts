import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AuthService } from '../../core/services/auth.service';
import { AuthState } from '../../state/auth.state';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';

/**
 * Dashboard mínimo: confirma quem está logado e permite sair. As telas de
 * negócio (patrimônio, composição por classe) vêm nas próximas sessões.
 */
@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ColdStartNoticeComponent],
  template: `
    <section class="dashboard">
      <app-cold-start-notice />

      <h1>Olá, {{ state.displayName() || 'bem-vindo' }}</h1>

      @if (state.user(); as user) {
        <dl class="profile">
          <dt>E-mail</dt>
          <dd>{{ user.email }}</dd>
          @if (user.baseCurrency) {
            <dt>Moeda base</dt>
            <dd>{{ user.baseCurrency }}</dd>
          }
          @if (user.timezone) {
            <dt>Fuso</dt>
            <dd>{{ user.timezone }}</dd>
          }
        </dl>
      }

      @if (loadError()) {
        <p class="form-error" role="alert">{{ loadError() }}</p>
      }
    </section>
  `,
  styles: `
    .dashboard {
      padding: 2rem;
    }
    h1 {
      margin: 0 0 1.5rem;
    }
    .profile {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 0.35rem 1rem;
      margin: 0;
      max-width: 28rem;
    }
    dt {
      color: #6b7280;
    }
    dd {
      margin: 0;
    }
  `,
})
export class DashboardComponent {
  private readonly auth = inject(AuthService);
  protected readonly state = inject(AuthState);
  protected readonly loadError = signal('');

  constructor() {
    // Rota protegida: valida na prática o token injetado pelo interceptor e,
    // se o access token estiver expirado, dispara a renovação.
    this.auth.loadProfile().subscribe({
      error: () => this.loadError.set('Não foi possível carregar seu perfil.'),
    });
  }
}
