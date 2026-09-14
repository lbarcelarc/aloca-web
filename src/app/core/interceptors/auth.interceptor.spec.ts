import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { authInterceptor } from './auth.interceptor';
import { AuthState } from '../../state/auth.state';
import { TokenStorageService } from '../services/token-storage.service';

function fakeStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k: string) => data.get(k) ?? null,
    key: (i: number) => [...data.keys()][i] ?? null,
    removeItem: (k: string) => data.delete(k) as unknown as void,
    setItem: (k: string, v: string) => data.set(k, v) as unknown as void,
  };
}

/**
 * ⚠️ **UM 401 NEM SEMPRE É SESSÃO EXPIRADA.**
 *
 * Duas rotas pedem a senha atual com o usuário JÁ logado — a troca de senha e
 * a exclusão da conta —, e nelas o 401 quer dizer "senha errada". Tratar os
 * dois casos igual deslogava quem só errou de senha: a renovação funcionava, a
 * requisição era repetida, o segundo 401 caía no `catchError` do logout.
 *
 * Achado no navegador em 11/09/2026, com a suíte verde: os specs de tela
 * mockam o HTTP sem interceptor nenhum, então este caminho não era exercitado
 * por ninguém. Este arquivo nasceu disso.
 */
describe('authInterceptor', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let storage: TokenStorageService;
  let state: AuthState;

  const URL = `${environment.apiUrl}/users/me`;

  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: fakeStorage(),
      configurable: true,
      writable: true,
    });
    localStorage.setItem(
      'aloca.auth',
      JSON.stringify({
        accessToken: 'access-velho',
        refreshToken: 'refresh-velho',
        user: { id: 1, email: 'lucas@aloca.test', name: 'Lucas' },
      }),
    );
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'login', children: [] }]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
    storage = TestBed.inject(TokenStorageService);
    state = TestBed.inject(AuthState);
    state.setAuthenticated({ id: 1, email: 'lucas@aloca.test', name: 'Lucas' });
  });

  const naoAutorizado = { status: 401, statusText: 'Unauthorized' };

  it('injeta o token e renova quando o access expirou', () => {
    let recebido: unknown = null;
    client.get(URL).subscribe((r) => (recebido = r));

    const primeira = http.expectOne(URL);
    expect(primeira.request.headers.get('Authorization')).toBe('Bearer access-velho');
    primeira.flush({ message: 'expirado' }, naoAutorizado);

    http
      .expectOne(`${environment.apiUrl}/auth/refresh`)
      .flush({ accessToken: 'access-novo', refreshToken: 'refresh-novo' });

    const repetida = http.expectOne(URL);
    expect(repetida.request.headers.get('Authorization')).toBe('Bearer access-novo');
    repetida.flush({ id: 1 });

    expect(recebido).toEqual({ id: 1 });
    expect(storage.read()?.accessToken).toBe('access-novo');
  });

  /**
   * ⚠️ O TESTE DO DEFEITO: a renovação dá certo, a requisição refeita toma o
   * SEGUNDO 401 — e isso é resposta da rota, não fim de sessão.
   */
  it('SEGUNDO 401 NÃO DESLOGA: senha errada não custa a sessão', () => {
    let erro: unknown = null;
    client
      .delete(URL, { body: { currentPassword: 'errada' } })
      .subscribe({ error: (e: unknown) => (erro = e) });

    http.expectOne(URL).flush({ message: 'Senha atual incorreta' }, naoAutorizado);
    http
      .expectOne(`${environment.apiUrl}/auth/refresh`)
      .flush({ accessToken: 'access-novo', refreshToken: 'refresh-novo' });
    http.expectOne(URL).flush({ message: 'Senha atual incorreta' }, naoAutorizado);

    // O erro chega a quem chamou, que é quem sabe o que este 401 significa.
    expect(erro).toBeTruthy();
    // E a sessão continua de pé: quem errou a senha não foi deslogado.
    expect(storage.read()).not.toBeNull();
    expect(state.isAuthenticated()).toBe(true);
  });

  it('falha da RENOVAÇÃO, essa sim, encerra a sessão', () => {
    client.get(URL).subscribe({ error: () => undefined });

    http.expectOne(URL).flush({ message: 'expirado' }, naoAutorizado);
    http
      .expectOne(`${environment.apiUrl}/auth/refresh`)
      .flush({ message: 'Refresh token inválido ou expirado' }, naoAutorizado);

    expect(storage.read()).toBeNull();
    expect(state.isAuthenticated()).toBe(false);
  });

  it('rota pública não leva token nem dispara renovação', () => {
    client.post(`${environment.apiUrl}/auth/login`, {}).subscribe({ error: () => undefined });

    const req = http.expectOne(`${environment.apiUrl}/auth/login`);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ message: 'credenciais inválidas' }, naoAutorizado);

    http.expectNone(`${environment.apiUrl}/auth/refresh`);
    expect(storage.read()).not.toBeNull();
  });
});
