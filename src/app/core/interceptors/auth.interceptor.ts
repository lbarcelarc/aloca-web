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
 * Retentativa única: a requisição refeita fica fora deste `catchError`, então
 * um segundo 401 propaga em vez de realimentar o ciclo.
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
        switchMap((fresh) => next(withToken(req, fresh))),
        catchError((refreshError: unknown) => {
          // Refresh token inválido, expirado ou já revogado: fim da sessão.
          auth.forceLogout(router.url);
          return throwError(() => refreshError);
        }),
      );
    }),
  );
};
