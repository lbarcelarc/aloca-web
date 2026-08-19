import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { User } from '../../core/models/auth.models';
import { AuthService } from '../../core/services/auth.service';
import { HealthService } from '../../core/services/health.service';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';
import { AuthState } from '../../state/auth.state';
import { ButtonDirective } from '../../shared/directives/button.directive';

/**
 * Configurações.
 *
 * A tela é pequena porque a API é pequena aqui: a superfície de conta tem
 * cinco endpoints (register, login, refresh, logout e `GET /users/me`) e
 * nenhum de escrita sobre o usuário — conferido rota a rota em 18/08/2026,
 * inclusive as que não estão no Swagger (`PATCH /users/me`,
 * `/auth/change-password`, `/auth/sessions`, `DELETE /users/me`: todas 404).
 *
 * Por isso o perfil é leitura, e a tela diz isso em vez de mostrar campos
 * desabilitados — campo cinza sugere que um dia habilita sozinho. As
 * pendências correspondentes estão no CLAUDE.md.
 *
 * `emailVerifiedAt` fica de fora de propósito: não existe fluxo de
 * verificação na API, então rotular "não verificado" criaria uma pendência
 * imaginária que o usuário não tem como resolver.
 */
@Component({
  selector: 'app-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ColdStartNoticeComponent, ButtonDirective],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
})
export class SettingsComponent {
  protected readonly state = inject(AuthState);
  private readonly auth = inject(AuthService);
  private readonly healthService = inject(HealthService);

  protected readonly apiUrl = environment.apiUrl;
  protected readonly profileError = signal(false);
  protected readonly health = signal<'checking' | 'up' | 'down'>('checking');
  protected readonly uptime = signal('');

  constructor() {
    this.loadProfile();
    this.checkHealth();
  }

  protected loadProfile(): void {
    this.profileError.set(false);
    this.auth.loadProfile().subscribe({ error: () => this.profileError.set(true) });
  }

  protected checkHealth(): void {
    this.health.set('checking');
    this.uptime.set('');
    this.healthService.check().subscribe({
      next: (result) => {
        this.health.set('up');
        this.uptime.set(formatUptime(result.uptimeSeconds));
      },
      error: () => this.health.set('down'),
    });
  }

  protected logout(): void {
    this.auth.logout();
  }

  /** `createdAt` vem em ISO; a data sai sem reinterpretar fuso. */
  protected memberSince(user: User): string {
    if (!user.createdAt) return '';
    const [year, month, day] = user.createdAt.slice(0, 10).split('-');
    return `${day}/${month}/${year}`;
  }
}

/** Tempo de pé em linguagem humana — segundos, não dinheiro. */
export function formatUptime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '';
  if (seconds < 60) return `${Math.floor(seconds)} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  return `${Math.floor(hours / 24)} dias`;
}
