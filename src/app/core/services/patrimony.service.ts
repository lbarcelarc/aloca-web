import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  BackfillResult,
  CaptureSnapshotResult,
  PatrimonySnapshot,
} from '../models/patrimony.models';

/**
 * Série mensal de patrimônio.
 *
 * Sem cache em signal: a série muda quando o ledger muda (import retroativo,
 * operação lançada com data antiga), e uma cópia guardada aqui ficaria velha
 * exatamente nos casos em que o número importa.
 */
@Injectable({ providedIn: 'root' })
export class PatrimonyService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/patrimony/snapshots`;

  series(range?: { from?: string; to?: string }): Observable<PatrimonySnapshot[]> {
    let params = new HttpParams();
    if (range?.from) params = params.set('from', range.from);
    if (range?.to) params = params.set('to', range.to);
    return this.http.get<PatrimonySnapshot[]>(this.url, { params });
  }

  /** Grava um mês fechado. Idempotente: em base COST o valor é recalculado. */
  capture(month?: string): Observable<CaptureSnapshotResult> {
    return this.http.post<CaptureSnapshotResult>(this.url, month ? { month } : {});
  }

  /**
   * Reconstrói a série inteira desde a primeira movimentação.
   *
   * Existe como BOTÃO porque não há cron configurado: sem disparo mensal,
   * alguém precisa mandar. E é o caminho certo depois de importar histórico
   * ou de lançar operação retroativa.
   */
  backfill(): Observable<BackfillResult> {
    return this.http.post<BackfillResult>(`${this.url}/backfill`, {});
  }
}
