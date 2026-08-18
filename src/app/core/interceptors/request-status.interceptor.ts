import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { finalize } from 'rxjs/operators';
import { RequestStatusService } from '../services/request-status.service';

/** Conta requisições em voo para alimentar o aviso de cold start. */
export const requestStatusInterceptor: HttpInterceptorFn = (req, next) => {
  const status = inject(RequestStatusService);
  status.start();
  return next(req).pipe(finalize(() => status.finish()));
};
