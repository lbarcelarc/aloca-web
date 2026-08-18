import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, effect, inject, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, defer, firstValueFrom, from, of, throwError, timer } from 'rxjs';
import { catchError, map, retry, shareReplay, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { AuthState } from '../../state/auth.state';
import {
  AuthResponse,
  AuthTokens,
  LoginPayload,
  RegisterPayload,
  User,
} from '../models/auth.models';
import { TokenStorageService } from './token-storage.service';

/** Nome do lock que serializa a renovação entre abas. */
const REFRESH_LOCK = 'aloca.auth.refresh';

/**
 * Espera antes de repetir uma renovação que falhou com 5xx.
 *
 * A API tem um bug conhecido: se o token novo é emitido no mesmo segundo do
 * token consumido, o payload do JWT fica idêntico (`iat` tem granularidade de
 * segundo e não há `jti`) e o insert bate numa constraint de unicidade,
 * devolvendo 500. Verificado contra produção: a operação é atômica — o refresh
 * token continua válido depois do 500 — então repetir no segundo seguinte
 * resolve. Quando o backend adicionar um `jti`, esta retentativa pode sair.
 */
const REFRESH_RETRY_DELAY_MS = 1_200;

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly storage = inject(TokenStorageService);
  private readonly state = inject(AuthState);
  private readonly router = inject(Router);

  /**
   * Renovação em voo, compartilhada por todas as requisições que tomarem 401
   * ao mesmo tempo. Enquanto não for `null`, ninguém dispara um segundo
   * `POST /auth/refresh` — o refresh token é rotacionado e de uso único.
   */
  private refreshInFlight: Observable<string> | null = null;

  constructor() {
    const session = this.storage.session();
    if (session) this.state.setAuthenticated(session.user as User);

    // Mantém o estado alinhado com o storage quando outra aba faz login,
    // renova ou encerra a sessão.
    effect(() => {
      const current = this.storage.session();
      untracked(() => {
        if (current) {
          if (!this.state.isAuthenticated()) {
            this.state.setAuthenticated(current.user as User);
          }
        } else if (this.state.isAuthenticated()) {
          this.state.clear();
          void this.router.navigate(['/login']);
        }
      });
    });
  }

  accessToken(): string | null {
    return this.storage.session()?.accessToken ?? null;
  }

  hasRefreshToken(): boolean {
    return !!this.storage.session()?.refreshToken;
  }

  login(payload: LoginPayload): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${environment.apiUrl}/auth/login`, payload)
      .pipe(tap((response) => this.startSession(response)));
  }

  register(payload: RegisterPayload): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${environment.apiUrl}/auth/register`, payload)
      .pipe(tap((response) => this.startSession(response)));
  }

  /** Perfil completo do usuário — rota protegida, exercita o interceptor. */
  loadProfile(): Observable<User> {
    return this.http
      .get<User>(`${environment.apiUrl}/users/me`)
      .pipe(tap((user) => this.state.patchUser(user)));
  }

  /** Revoga o refresh token na API e encerra a sessão local. */
  logout(): void {
    const refreshToken = this.storage.session()?.refreshToken;
    if (refreshToken) {
      // Idempotente na API; se falhar, a sessão local é encerrada mesmo assim.
      this.http
        .post(`${environment.apiUrl}/auth/logout`, { refreshToken })
        .pipe(catchError(() => of(null)))
        .subscribe();
    }
    this.endSession();
    void this.router.navigate(['/login']);
  }

  /**
   * Renovação com single-flight.
   *
   * @param failedToken access token que recebeu 401. Se ele já não é o token
   *        corrente, outra requisição renovou nesse meio-tempo e basta repetir
   *        com o token novo — sem gastar mais um refresh token.
   */
  refreshAccessToken(failedToken: string | null): Observable<string> {
    const current = this.accessToken();
    if (failedToken && current && failedToken !== current) return of(current);
    if (this.refreshInFlight) return this.refreshInFlight;

    const refreshToken = this.storage.session()?.refreshToken;
    if (!refreshToken) {
      return throwError(() => new Error('Sessão sem refresh token.'));
    }

    this.refreshInFlight = defer(() => this.refreshUnderLock(refreshToken)).pipe(
      // Libera o slot assim que a renovação resolve: os inscritos que já
      // estavam esperando recebem o valor do `shareReplay`, e um 401 futuro
      // pode iniciar uma renovação nova.
      tap({
        next: () => (this.refreshInFlight = null),
        error: () => (this.refreshInFlight = null),
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    return this.refreshInFlight;
  }

  /** Encerra a sessão local e manda para o login, guardando a rota de destino. */
  forceLogout(returnUrl?: string): void {
    this.endSession();
    void this.router.navigate(['/login'], {
      queryParams: returnUrl && returnUrl !== '/login' ? { returnUrl } : {},
    });
  }

  /**
   * Serializa a renovação também entre abas. Sem isso, duas abas com 401
   * simultâneo consumiriam o mesmo refresh token e uma delas seria deslogada.
   */
  private refreshUnderLock(refreshToken: string): Observable<string> {
    const locks = navigator.locks;
    if (!locks) return this.performRefresh(refreshToken);

    return from(
      locks.request(REFRESH_LOCK, async () => {
        // Dentro do lock, relê o storage: outra aba pode ter rotacionado
        // enquanto esperávamos, e o token que trouxemos já estar consumido.
        const stored = this.storage.read();
        if (!stored?.refreshToken) {
          throw new Error('Sessão encerrada durante a renovação.');
        }
        if (stored.refreshToken !== refreshToken) {
          this.storage.save(stored);
          return stored.accessToken;
        }
        return firstValueFrom(this.performRefresh(stored.refreshToken));
      }),
    );
  }

  private performRefresh(refreshToken: string): Observable<string> {
    return this.http.post<AuthTokens>(`${environment.apiUrl}/auth/refresh`, { refreshToken }).pipe(
      // Só 5xx é repetido: 401 significa token revogado, e insistir nele
      // seria justamente reenviar um refresh token já consumido.
      retry({
        count: 1,
        delay: (error: unknown) =>
          error instanceof HttpErrorResponse && error.status >= 500
            ? timer(REFRESH_RETRY_DELAY_MS)
            : throwError(() => error),
      }),
      map((tokens) => {
        // A resposta de /auth/refresh traz só o par de tokens; o usuário
        // corrente é preservado.
        const user = this.storage.read()?.user ?? this.state.user();
        this.storage.save({
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          user: user as User,
        });
        return tokens.accessToken;
      }),
    );
  }

  private startSession(response: AuthResponse): void {
    this.storage.save({
      accessToken: response.accessToken,
      refreshToken: response.refreshToken,
      user: response.user,
    });
    this.state.setAuthenticated(response.user as User);
  }

  private endSession(): void {
    this.refreshInFlight = null;
    this.storage.clear();
    this.state.clear();
  }
}
