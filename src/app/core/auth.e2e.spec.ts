import {
  HttpInterceptorFn,
  provideHttpClient,
  withFetch,
  withInterceptors,
} from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthState } from '../state/auth.state';
import { authInterceptor } from './interceptors/auth.interceptor';
import { AuthService } from './services/auth.service';
import { TokenStorageService } from './services/token-storage.service';

/**
 * Teste de integração contra a API de produção. Não roda no `ng test` comum:
 * exige ALOCA_E2E=1, porque cria um usuário de verdade e depende da rede.
 *
 *   ALOCA_E2E=1 npm test
 */
const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
const enabled = env?.['ALOCA_E2E'] === '1';
const API_URL = env?.['ALOCA_API_URL'] ?? 'https://aloca-api.onrender.com';

/** Cold start do Render: nada de timeout curto por aqui. */
const TIMEOUT = 120_000;

/** Refresh tokens efetivamente enviados, para provar que só um foi gasto. */
const refreshTokensSent: string[] = [];
const spyInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.url.endsWith('/auth/refresh')) {
    refreshTokensSent.push((req.body as { refreshToken: string }).refreshToken);
  }
  return next(req);
};

/** Quantos refresh tokens distintos foram consumidos. */
function tokensSpent(): number {
  return new Set(refreshTokensSent).size;
}

async function refreshStatus(refreshToken: string): Promise<number> {
  const response = await fetch(`${API_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });
  return response.status;
}

/**
 * `AuthService.logout()` encerra a sessão local na hora e dispara a revogação
 * sem esperar por ela — travar a UI numa chamada de rede para deslogar seria
 * pior, ainda mais com o cold start do Render. Então o teste espera a
 * revogação acontecer em vez de assumir que já aconteceu.
 */
async function waitForRevocation(refreshToken: string): Promise<number> {
  const deadline = Date.now() + 30_000;
  let status = await refreshStatus(refreshToken);
  while (status !== 401 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    status = await refreshStatus(refreshToken);
  }
  return status;
}

describe.runIf(enabled)('autenticação contra a API real', () => {
  let auth: AuthService;
  let storage: TokenStorageService;
  let state: AuthState;

  const email = `aloca-web-e2e-${Date.now()}@example.com`;
  const password = 'S3nhaForte!23';

  beforeAll(() => {
    (environment as { apiUrl: string }).apiUrl = API_URL;

    // O Node 25 expõe um `localStorage` global experimental que sobrepõe o do
    // jsdom e vem inutilizável sem `--localstorage-file`. Só afeta o ambiente
    // de teste; no navegador é o Storage nativo.
    if (typeof localStorage?.clear !== 'function') {
      const memory = new Map<string, string>();
      Object.defineProperty(globalThis, 'localStorage', {
        value: {
          getItem: (key: string) => memory.get(key) ?? null,
          setItem: (key: string, value: string) => void memory.set(key, value),
          removeItem: (key: string) => void memory.delete(key),
          clear: () => memory.clear(),
        },
        configurable: true,
      });
    }

    // jsdom não implementa Web Locks; o polyfill abaixo faz o caminho do lock
    // ser realmente exercitado em vez de cair no fallback.
    if (!('locks' in navigator)) {
      let chain = Promise.resolve<unknown>(undefined);
      Object.defineProperty(navigator, 'locks', {
        value: {
          request: (_name: string, callback: () => Promise<unknown>) => {
            const result = chain.then(() => callback());
            chain = result.catch(() => undefined);
            return result;
          },
        },
        configurable: true,
      });
    }
  });

  beforeEach(() => {
    localStorage.clear();
    refreshTokensSent.length = 0;
    TestBed.configureTestingModule({
      providers: [
        // Rota mínima para o redirecionamento pós-falha de renovação resolver.
        provideRouter([{ path: 'login', children: [] }]),
        provideHttpClient(withFetch(), withInterceptors([spyInterceptor, authInterceptor])),
      ],
    });
    auth = TestBed.inject(AuthService);
    storage = TestBed.inject(TokenStorageService);
    state = TestBed.inject(AuthState);
  });

  it(
    'registra, autentica e acessa rota protegida',
    async () => {
      const registered = await firstValueFrom(
        auth.register({ email, password, name: 'Usuario E2E Aloca' }),
      );
      expect(registered.user.email).toBe(email);
      expect(state.isAuthenticated()).toBe(true);

      const profile = await firstValueFrom(auth.loadProfile());
      expect(profile.email).toBe(email);
      expect(profile.baseCurrency).toBeTruthy();
    },
    TIMEOUT,
  );

  it(
    'renova uma única vez quando várias requisições tomam 401 juntas',
    async () => {
      await firstValueFrom(auth.login({ email, password }));
      const before = storage.read()!;

      // Access token inválido com refresh token válido: é o estado em que o
      // app fica quando o access expira (15 min de vida, segundo o JWT).
      storage.save({ ...before, accessToken: `${before.accessToken}corrompido` });
      refreshTokensSent.length = 0;

      const results = await Promise.all([
        firstValueFrom(auth.loadProfile()),
        firstValueFrom(auth.loadProfile()),
        firstValueFrom(auth.loadProfile()),
      ]);

      // Todas as três se recuperaram do 401 e voltaram com dados.
      for (const profile of results) expect(profile.email).toBe(email);

      // Uma única chamada de renovação, gastando um único refresh token, mesmo
      // com três 401 simultâneos: é o que impede reenviar um token já
      // consumido.
      expect(refreshTokensSent).toHaveLength(1);
      expect(tokensSpent()).toBe(1);

      const after = storage.read()!;
      expect(after.refreshToken).not.toBe(before.refreshToken);
      expect(after.accessToken).not.toBe(before.accessToken);
    },
    TIMEOUT,
  );

  it(
    'encerra a sessão quando o refresh token não vale mais',
    async () => {
      await firstValueFrom(auth.login({ email, password }));
      const session = storage.read()!;

      // Simula o par que o app teria depois de o refresh token ser revogado
      // (logout em outra aba, ou token já rotacionado por outro cliente).
      storage.save({
        accessToken: `${session.accessToken}corrompido`,
        refreshToken: `${session.refreshToken}corrompido`,
        user: session.user,
      });

      await expect(firstValueFrom(auth.loadProfile())).rejects.toBeTruthy();
      expect(storage.read()).toBeNull();
      expect(state.isAuthenticated()).toBe(false);
    },
    TIMEOUT,
  );

  it(
    'logout revoga o refresh token na API',
    async () => {
      const session = await firstValueFrom(auth.login({ email, password }));
      auth.logout();

      // A sessão local some imediatamente, sem depender da rede.
      expect(storage.read()).toBeNull();

      // E o refresh token deixa de valer na API.
      expect(await waitForRevocation(session.refreshToken)).toBe(401);
    },
    TIMEOUT,
  );
});
