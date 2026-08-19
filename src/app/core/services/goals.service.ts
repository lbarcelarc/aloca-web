import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CreateGoalPayload, Goal, UpdateGoalPayload } from '../models/goal.models';

/**
 * Metas. Mora em `core/` porque o dashboard também consome, para o resumo
 * de progresso.
 *
 * Sem cache em signal: o progresso é recalculado pela API a cada
 * leitura e a promoção para ATINGIDA acontece **na própria consulta** —
 * guardar a lista entre navegações mostraria progresso velho.
 */
@Injectable({ providedIn: 'root' })
export class GoalsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/goals`;

  list(): Observable<Goal[]> {
    return this.http.get<Goal[]>(this.url);
  }

  create(payload: CreateGoalPayload): Observable<Goal> {
    return this.http.post<Goal>(this.url, payload);
  }

  update(id: string, payload: UpdateGoalPayload): Observable<Goal> {
    return this.http.patch<Goal>(`${this.url}/${id}`, payload);
  }

  remove(id: string): Observable<unknown> {
    return this.http.delete(`${this.url}/${id}`);
  }

  /** Arquiva a meta. Não apaga nada — `reopen` desfaz. */
  cancel(id: string): Observable<Goal> {
    return this.http.patch<Goal>(`${this.url}/${id}/cancel`, {});
  }

  reopen(id: string): Observable<Goal> {
    return this.http.patch<Goal>(`${this.url}/${id}/reopen`, {});
  }
}
