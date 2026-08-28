import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { finalize } from 'rxjs/operators';
import { RequestStatusService } from '../services/request-status.service';

/**
 * Conta requisições em voo para alimentar o aviso de cold start — e conta as
 * ESCRITAS à parte, que é o que a recarga automática da versão nova precisa
 * saber antes de recarregar sozinha.
 */
export const requestStatusInterceptor: HttpInterceptorFn = (req, next) => {
  const status = inject(RequestStatusService);
  const write = req.method !== 'GET' && req.method !== 'HEAD';
  status.start(write);
  return next(req).pipe(finalize(() => status.finish(write)));
};
