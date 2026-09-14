import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { throwError } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { AuthService } from '../services/auth.service';

/** Rotas que não levam Authorization e nunca disparam renovação. */
const PUBLIC_AUTH_ROUTES = ['/auth/login', '/auth/register', '/auth/refresh'];

function isPublicAuthRoute(url: string): boolean {
  return PUBLIC_AUTH_ROUTES.some((route) => url.includes(route));
}

function withToken<T>(req: HttpRequest<T>, token: string): HttpRequest<T> {
  return req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
}

/**
 * Injeta o access token e trata 401 renovando a sessão.
 *
 * Concorrência: a renovação vive no `AuthService` como um único observable
 * compartilhado. N requisições que tomem 401 ao mesmo tempo se inscrevem no
 * mesmo stream, então sai um único `POST /auth/refresh` — o que importa aqui
 * porque o refresh token da API é rotacionado e de uso único.
 *
 * ⚠️ **SÓ A FALHA DA RENOVAÇÃO ENCERRA A SESSÃO — e por um tempo não foi
 * assim.** O `catchError` do logout vinha DEPOIS do `switchMap`, então ele
 * cobria as duas coisas: a renovação e a requisição refeita. O docblock daqui
 * afirmava o contrário ("a requisição refeita fica fora deste `catchError`"),
 * e a afirmação sobreviveu desde o primeiro commit porque nada a exercitava.
 *
 * O defeito só aparece onde um 401 significa CREDENCIAL ERRADA em vez de
 * sessão expirada — e é exatamente o caso das duas rotas que pedem a senha
 * atual com o usuário já logado: `POST /auth/change-password` e
 * `DELETE /users/me`. Medido no navegador em 11/09/2026: digitar a senha
 * errada no diálogo de exclusão renovava a sessão (com sucesso), repetia a
 * requisição, tomava o segundo 401 — e DESLOGAVA a pessoa, que tinha só errado
 * de senha. Nenhum teste pegou: os specs de tela mockam o HTTP sem
 * interceptor, e o e2e não exercitava credencial errada.
 *
 * Com o `catchError` ANTES do `switchMap`, ele vê só o erro da renovação. O
 * erro da requisição refeita passa direto para quem chamou, que é quem sabe o
 * que um 401 significa naquela rota.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (isPublicAuthRoute(req.url)) return next(req);

  const token = auth.accessToken();
  const authorized = token ? withToken(req, token) : req;

  return next(authorized).pipe(
    catchError((error: unknown) => {
      const is401 = error instanceof HttpErrorResponse && error.status === 401;
      if (!is401 || !auth.hasRefreshToken()) return throwError(() => error);

      return auth.refreshAccessToken(token).pipe(
        catchError((refreshError: unknown) => {
          // Refresh token inválido, expirado ou já revogado: fim da sessão.
          // A ORDEM IMPORTA: este `catchError` vem antes do `switchMap` para
          // ver só a renovação. Depois dele, ele veria também o 401 da
          // requisição refeita — e derrubaria a sessão de quem apenas digitou
          // a senha errada.
          auth.forceLogout(router.url);
          return throwError(() => refreshError);
        }),
        switchMap((fresh) => next(withToken(req, fresh))),
      );
    }),
  );
};
