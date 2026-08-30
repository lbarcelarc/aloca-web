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
   * IDEMPOTENTE NAS DUAS BASES desde 30/08/2026, e a assimetria antiga
   * caiu junto: `MARKET` respondia **409** ao capturar de novo, porque o
   * preço daquele fechamento não era reproduzível. Com a série reconstruída
   * do FECHAMENTO de cada mês ele é, e gravar de novo devolve 200 com
   * `recalculated` e `previousTotal`.
   *
   * O 409 que restou significa outra coisa: evento corporativo que a bolsa
   * registrou e o ledger não tem. Ver `patrimony-capture-failure.ts`.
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
   *
   * **`basis` passou a existir em 30/08/2026**, e a omissão continua caindo
   * em COST — que é o comportamento que esta rota sempre teve. Antes disso,
   * `MARKET` era recusado com 400 e a frase dizia que não era limitação
   * temporária; hoje a série a mercado é reconstruída do fechamento de cada
   * mês, e é aqui que ela é pedida.
   */
  backfill(basis?: PatrimonyBasis): Observable<BackfillResult> {
    const body: Record<string, string> = {};
    if (basis) body['basis'] = basis;
    return this.http.post<BackfillResult>(`${this.url}/backfill`, body);
  }

  /**
   * Remove o ponto de um mês.
   *
   * Deixou de ser a saída de um 409 — capturar de novo já não é recusado —
   * e virou o que sempre foi por baixo: descartar um ponto sabidamente
   * errado. Ponto errado é pior que ponto nenhum, porque o gráfico desenha
   * normalmente.
   *
   * A resposta traz o ponto REMOVIDO e a `consequence`, que diz de quem
   * depende recuperá-lo: COST volta do ledger; MARKET volta do provedor
   * externo, que pode não ter mais o papel.
   */
  remove(month: string, basis: PatrimonyBasis): Observable<RemoveSnapshotResult> {
    return this.http.delete<RemoveSnapshotResult>(`${this.url}/${month}`, { params: { basis } });
  }
}
