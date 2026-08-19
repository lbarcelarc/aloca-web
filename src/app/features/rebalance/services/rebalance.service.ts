import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  AllocationTarget,
  CreateAllocationTargetPayload,
  RebalanceSimulation,
  SimulateRebalancePayload,
} from '../../../core/models/rebalance.models';

/**
 * Rebalanceamento. As metas ficam num signal porque as duas telas da feature
 * dependem delas: a de metas para editar, a de simulação para saber se há
 * alguma antes de oferecer o formulário.
 */
@Injectable({ providedIn: 'root' })
export class RebalanceService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/rebalance`;

  private readonly targetsSignal = signal<AllocationTarget[]>([]);
  readonly targets = this.targetsSignal.asReadonly();

  list(): Observable<AllocationTarget[]> {
    return this.http
      .get<AllocationTarget[]>(`${this.url}/targets`)
      .pipe(tap((targets) => this.targetsSignal.set(targets)));
  }

  create(payload: CreateAllocationTargetPayload): Observable<AllocationTarget> {
    return this.http
      .post<AllocationTarget>(`${this.url}/targets`, payload)
      .pipe(tap((created) => this.targetsSignal.update((all) => [...all, created])));
  }

  /** Só o percentual muda: o alvo (ativo ou classe) é definido na criação. */
  update(id: string, targetPercentage: string): Observable<AllocationTarget> {
    return this.http
      .patch<AllocationTarget>(`${this.url}/targets/${id}`, { targetPercentage })
      .pipe(
        tap((updated) =>
          this.targetsSignal.update((all) => all.map((item) => (item.id === id ? updated : item))),
        ),
      );
  }

  remove(id: string): Observable<unknown> {
    return this.http
      .delete(`${this.url}/targets/${id}`)
      .pipe(tap(() => this.targetsSignal.update((all) => all.filter((item) => item.id !== id))));
  }

  /** Não persiste nada: devolve compras recomendadas e alertas. */
  simulate(payload: SimulateRebalancePayload): Observable<RebalanceSimulation> {
    return this.http.post<RebalanceSimulation>(`${this.url}/simulate`, payload);
  }
}
