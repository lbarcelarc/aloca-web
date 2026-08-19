import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { User } from '../../core/models/auth.models';
import { AuthService } from '../../core/services/auth.service';
import { HealthService } from '../../core/services/health.service';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';
import { AuthState } from '../../state/auth.state';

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
  imports: [ColdStartNoticeComponent],
  template: `
    <section class="feature">
      <header class="page-header"><h1>Configurações</h1></header>

      <app-cold-start-notice />

      <div class="stack">
        <section class="block">
          <h2>Perfil</h2>

          @if (profileError()) {
            <p class="muted">
              Não foi possível carregar o perfil.
              <button type="button" class="btn link" (click)="loadProfile()">Tentar de novo</button>
            </p>
          } @else if (state.user(); as user) {
            <dl>
              <div>
                <dt>Nome</dt>
                <dd>{{ user.name }}</dd>
              </div>
              <div>
                <dt>E-mail</dt>
                <dd>{{ user.email }}</dd>
              </div>
              @if (user.baseCurrency) {
                <div>
                  <dt>Moeda base</dt>
                  <dd>{{ user.baseCurrency }}</dd>
                </div>
              }
              @if (user.timezone) {
                <div>
                  <dt>Fuso horário</dt>
                  <dd>{{ user.timezone }}</dd>
                </div>
              }
              @if (memberSince(user); as since) {
                <div>
                  <dt>Conta criada em</dt>
                  <dd>{{ since }}</dd>
                </div>
              }
            </dl>

            <p class="note muted">
              Estes dados ainda não podem ser alterados por aqui: a API não tem endpoint de edição
              de perfil nem de troca de senha. Está registrado como pendência — quando existir, os
              campos passam a ser editáveis nesta mesma tela.
            </p>
          } @else {
            <p class="muted">Carregando…</p>
          }
        </section>

        <section class="block">
          <h2>Sessão</h2>
          <!-- O que o botão faz de fato: revoga o refresh token DESTA sessão.
               O access token de outros dispositivos segue válido até expirar,
               e não há endpoint para encerrar todas as sessões. -->
          <p class="note">
            Sair encerra <strong>esta</strong> sessão neste navegador. Se você entrou em outro
            dispositivo, ele continua conectado até o acesso dele expirar — a API não oferece
            "encerrar todas as sessões".
          </p>
          <button type="button" class="btn danger" (click)="logout()">Sair desta sessão</button>
        </section>

        <section class="block">
          <h2>Sobre</h2>
          <dl>
            <div>
              <dt>API em uso</dt>
              <dd>
                <code>{{ apiUrl }}</code>
              </dd>
            </div>
            <div>
              <dt>Disponibilidade</dt>
              <dd>
                @switch (health()) {
                  @case ('checking') {
                    <span class="muted">verificando…</span>
                  }
                  @case ('up') {
                    <span class="up">no ar</span>
                    @if (uptime(); as time) {
                      <span class="muted">· de pé há {{ time }}</span>
                    }
                  }
                  @case ('down') {
                    <span class="down">sem resposta</span>
                  }
                }
                <button type="button" class="btn link" (click)="checkHealth()">Verificar</button>
              </dd>
            </div>
          </dl>
          <p class="note muted">
            A API roda em plano gratuito e hiberna depois de alguns minutos parada. Uma primeira
            resposta demorada costuma ser o serviço acordando, não uma falha — este teste ajuda a
            distinguir uma coisa da outra.
          </p>
        </section>
      </div>
    </section>
  `,
  styles: `
    .feature {
      padding: 1.5rem 2rem 3rem;
    }
    .stack {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      max-width: 42rem;
    }
    .block {
      padding: 1.1rem 1.4rem;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      background: #fff;
    }
    h2 {
      margin: 0 0 0.75rem;
      font-size: 1rem;
    }
    dl {
      margin: 0;
    }
    dl > div {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.35rem 0;
      border-bottom: 1px solid #f1f3f5;
      font-size: 0.9375rem;
    }
    dl > div:last-child {
      border-bottom: 0;
    }
    dt {
      color: #4b5563;
    }
    dd {
      margin: 0;
      text-align: right;
    }
    code {
      font-size: 0.875rem;
    }
    .note {
      margin: 0.85rem 0 0;
      font-size: 0.8125rem;
      line-height: 1.5;
    }
    .block .btn.danger {
      margin-top: 0.85rem;
    }
    .up {
      color: #047857;
      font-weight: 600;
    }
    .down {
      color: #b3261e;
      font-weight: 600;
    }
    dd .btn.link {
      margin-left: 0.5rem;
      font-size: 0.8125rem;
    }
  `,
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
