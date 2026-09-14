import { HttpClient } from '@angular/common/http';
import { Injectable, effect, inject, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, defer, firstValueFrom, from, of, throwError } from 'rxjs';
import { catchError, map, shareReplay, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { AccountDeletionState } from '../../state/account-deletion.state';
import { AuthState } from '../../state/auth.state';
import {
  AccountDeletionReceipt,
  AuthResponse,
  AuthTokens,
  DeleteAccountPayload,
  LoginPayload,
  ChangePasswordPayload,
  RegisterPayload,
  UpdateProfilePayload,
  User,
} from '../models/auth.models';
import { TokenStorageService } from './token-storage.service';

/** Nome do lock que serializa a renovação entre abas. */
const REFRESH_LOCK = 'aloca.auth.refresh';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly storage = inject(TokenStorageService);
  private readonly state = inject(AuthState);
  private readonly router = inject(Router);
  private readonly deletionState = inject(AccountDeletionState);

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

  /**
   * Edita o perfil. Medido contra a API em 10/09/2026: só `name`.
   *
   * ⚠️ **O NOME TAMBÉM VAI PARA O STORAGE, e não só para o estado.** A sessão
   * gravada carrega `user`, e é dela que a casca lê o nome ao abrir o app: sem
   * esta linha, o disco de iniciais e a saudação voltariam ao nome ANTIGO no
   * próximo carregamento, com a tela de Ajustes mostrando o novo. Duas fontes
   * de verdade sobre a mesma coisa, divergindo num F5.
   */
  updateProfile(payload: UpdateProfilePayload): Observable<User> {
    return this.http.patch<User>(`${environment.apiUrl}/users/me`, payload).pipe(
      tap((user) => {
        this.state.patchUser(user);
        const session = this.storage.read();
        if (session) {
          this.storage.save({ ...session, user: { ...session.user, name: user.name } });
        }
      }),
    );
  }

  /**
   * Troca a senha e ADOTA o par novo de tokens que a API devolve.
   *
   * ⚠️ **A adoção não é conveniência, é o que impede o auto-logout.** Medido
   * contra a API: a troca revoga TODOS os refresh tokens do usuário, o desta
   * sessão inclusive. Seguir com o par antigo deixaria a tela funcionando até
   * o access token expirar e cair num 401 que o interceptor não consegue
   * renovar — quem trocou a senha seria deslogado alguns minutos depois, sem
   * relação aparente com o que fez.
   */
  changePassword(payload: ChangePasswordPayload): Observable<AuthTokens> {
    return this.http
      .post<AuthTokens>(`${environment.apiUrl}/auth/change-password`, payload)
      .pipe(tap((tokens) => this.adoptTokens(tokens)));
  }

  /**
   * Exclui a conta, guarda o recibo e ENCERRA A SESSÃO NA MESMA HORA.
   *
   * ⚠️ **O encerramento imediato não é zelo: é o conserto de um estado que foi
   * MEDIDO em 11/09/2026 e que contradiz o docblock da própria API.** Ela
   * afirma que o token órfão "só encontra 404 em toda rota"; o que acontece de
   * verdade é pior, porque não parece defeito nenhum:
   *
   *   GET /users/me       -> 200 com CORPO VAZIO
   *   GET /accounts       -> 200 []
   *   GET /transactions   -> 200 []
   *   GET /dashboard/summary -> 200 com tudo zerado
   *
   * Ou seja: sem encerrar a sessão aqui, quem apagou a conta continuaria
   * navegando num app que parece FUNCIONANDO e recém-criado — saldo R$ 0,00,
   * nenhum lançamento —, indistinguível de uma conta nova. Nada estoura,
   * nada redireciona, e não há 401 nenhum para o interceptor derrubar. A
   * primeira ESCRITA é que responde 500, porque a FK aponta para um usuário
   * que não existe mais.
   *
   * Por isso a sessão morre aqui, e não em reação a um erro que não vem.
   *
   * `endSession` não navega — quem navega é a tela, para o recibo. O efeito do
   * construtor não atropela: ele só manda para o login quando o storage esvazia
   * com o estado ainda autenticado, e `endSession` limpa os dois juntos. É o
   * mesmo arranjo que o `logout()` já usa.
   */
  deleteAccount(payload: DeleteAccountPayload): Observable<AccountDeletionReceipt> {
    return this.http
      .delete<AccountDeletionReceipt>(`${environment.apiUrl}/users/me`, { body: payload })
      .pipe(
        tap((receipt) => {
          this.deletionState.set(receipt);
          this.endSession();
        }),
      );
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
      map((tokens) => {
        // A resposta de /auth/refresh traz só o par de tokens; o usuário
        // corrente é preservado.
        this.adoptTokens(tokens);
        return tokens.accessToken;
      }),
    );
  }

  /**
   * Substitui o par de tokens preservando o usuário corrente — a resposta de
   * `/auth/refresh` e a de `/auth/change-password` têm a mesma forma e o mesmo
   * cuidado: nenhuma das duas devolve `user`, e sobrescrever a sessão sem ele
   * apagaria o nome e o e-mail que a casca lê.
   */
  private adoptTokens(tokens: AuthTokens): void {
    const user = this.storage.read()?.user ?? this.state.user();
    if (!user) return;
    this.storage.save({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user,
    });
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
