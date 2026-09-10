import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CreateRecurrencePayload,
  RecurrenceDeletionReceipt,
  RecurrenceRule,
  RecurrenceUpdateResult,
  UpdateRecurrencePayload,
} from '../models/recurrence.models';

/**
 * Regras de lançamento recorrente.
 *
 * ⚠️ **`GET /recurrences` GRAVA**, e isso é desenho da API, não efeito
 * colateral: não há CRON no projeto, então a série avança no preenchimento
 * preguiçoso — ler a lista é o que faz o horizonte andar. A consequência aqui
 * é que a lista NÃO é cacheável em signal como as de raiz: o valor de uma
 * leitura é o estado do momento, e guardá-lo esconderia justamente o avanço.
 *
 * Sem cache também por outra razão: escrever numa regra muda LANÇAMENTOS, e
 * quem recarrega esses é o `refreshOnWriteInterceptor`. Um cache local aqui
 * seria uma terceira fonte da mesma verdade.
 */
@Injectable({ providedIn: 'root' })
export class RecurrencesService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/recurrences`;

  list(): Observable<RecurrenceRule[]> {
    return this.http.get<RecurrenceRule[]>(this.url);
  }

  create(payload: CreateRecurrencePayload): Observable<RecurrenceRule> {
    return this.http.post<RecurrenceRule>(this.url, payload);
  }

  /**
   * Edita a REGRA e as ocorrências futuras ainda pendentes, na mesma
   * transação de banco do lado de lá. Ocorrência já paga nunca é tocada.
   */
  update(id: number, payload: UpdateRecurrencePayload): Observable<RecurrenceUpdateResult> {
    return this.http.patch<RecurrenceUpdateResult>(`${this.url}/${id}`, payload);
  }

  /** Retomada de uma regra suspensa — ato explícito, nunca automático. */
  resume(id: number): Observable<RecurrenceRule> {
    return this.http.post<RecurrenceRule>(`${this.url}/${id}/resume`, {});
  }

  remove(id: number): Observable<RecurrenceDeletionReceipt> {
    return this.http.delete<RecurrenceDeletionReceipt>(`${this.url}/${id}`);
  }
}
