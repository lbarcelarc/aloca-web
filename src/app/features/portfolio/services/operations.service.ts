import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  CreateOperationPayload,
  Operation,
  OperationFilters,
  UpdateOperationPayload,
  UpdateOperationResult,
} from '../../../core/models/portfolio.models';

@Injectable({ providedIn: 'root' })
export class OperationsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/operations`;

  list(filters: OperationFilters = {}): Observable<Operation[]> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value) params = params.set(key, value);
    }
    return this.http.get<Operation[]>(this.url, { params });
  }

  create(payload: CreateOperationPayload): Observable<Operation> {
    return this.http.post<Operation>(this.url, payload);
  }

  /**
   * Corrige uma operação. O corpo é MONTADO POR DIFERENÇA em quem chama —
   * ver `buildUpdatePayload` — porque neste contrato `null` limpa o campo e
   * ausente é "não mexe". Este método não completa nada: o que chegar aqui é
   * exatamente o que vai no corpo.
   *
   * A resposta é `UpdateOperationResult`, não a operação: os avisos e o
   * `cashMovementChange` vêm com ela e precisam de tela.
   */
  update(id: string, payload: UpdateOperationPayload): Observable<UpdateOperationResult> {
    return this.http.patch<UpdateOperationResult>(`${this.url}/${id}`, payload);
  }

  remove(id: string): Observable<unknown> {
    return this.http.delete(`${this.url}/${id}`);
  }
}
