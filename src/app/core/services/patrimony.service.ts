import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  BackfillResult,
  CaptureSnapshotResult,
  PatrimonyBasis,
  PatrimonySnapshot,
  RemoveSnapshotResult,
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

  /**
   * A série de UMA base. Nunca das duas juntas.
   *
   * A API filtra por `basis` e devolve uma lista só; misturar COST e MARKET
   * numa consulta produziria dois pontos por mês sem nada dizendo qual é
   * qual. Quem quer as duas linhas pede duas vezes — ver
   * `PatrimonySeriesComponent`.
   */
  series(range?: {
    from?: string;
    to?: string;
    basis?: PatrimonyBasis;
  }): Observable<PatrimonySnapshot[]> {
    let params = new HttpParams();
    if (range?.from) params = params.set('from', range.from);
    if (range?.to) params = params.set('to', range.to);
    if (range?.basis) params = params.set('basis', range.basis);
    return this.http.get<PatrimonySnapshot[]>(this.url, { params });
  }

  /**
   * Grava um mês fechado.
   *
   * Em `COST` é idempotente e o valor é RECALCULADO — o passado muda
   * (import retroativo), e um ponto congelado passaria a discordar do
   * sistema. Em `MARKET` é o oposto: capturar de novo responde **409**,
   * porque o preço daquele fechamento não é reproduzível e regravar poria a
   * foto de hoje no lugar do histórico.
   */
  capture(month?: string, basis?: PatrimonyBasis): Observable<CaptureSnapshotResult> {
    const body: Record<string, string> = {};
    if (month) body['month'] = month;
    if (basis) body['basis'] = basis;
    return this.http.post<CaptureSnapshotResult>(this.url, body);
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

  /**
   * Remove o ponto de um mês.
   *
   * É a saída do 409 de MARKET, que manda descartar a linha antes de
   * capturar de novo — instrução que até 29/08/2026 não tinha como ser
   * seguida por tela nenhuma.
   *
   * A resposta traz o ponto REMOVIDO, e não é redundância: em MARKET ela é o
   * único registro que resta de um número que não se reproduz.
   */
  remove(month: string, basis: PatrimonyBasis): Observable<RemoveSnapshotResult> {
    return this.http.delete<RemoveSnapshotResult>(
      `${this.url}/${month}`,
      { params: { basis } },
    );
  }
}
