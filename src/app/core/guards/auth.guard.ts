import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthState } from '../../state/auth.state';

/** Protege tudo que não seja login/registro. */
export const authGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  if (inject(AuthState).isAuthenticated()) return true;
  return router.createUrlTree(['/login'], {
    queryParams: state.url && state.url !== '/' ? { returnUrl: state.url } : {},
  });
};

/** Impede que um usuário logado volte para login/registro. */
export const guestGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(AuthState).isAuthenticated() ? router.createUrlTree(['/dashboard']) : true;
};
