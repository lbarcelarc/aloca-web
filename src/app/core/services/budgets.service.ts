import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Budget, UpsertBudgetPayload } from '../models/cash-flow.models';
import { toApiMonth } from '../../shared/format/month';

/**
 * Orçamentos. Mora em `core/` porque o dashboard também consome: é do
 * consumo do orçamento que sai o alerta de limite estourado.
 *
 * Diferente de categorias, não há cache em signal: a lista depende
 * do mês exibido e traz o `spent` calculado na hora pela API — guardar isso
 * entre navegações mostraria um gasto desatualizado.
 */
@Injectable({ providedIn: 'root' })
export class BudgetsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/budgets`;

  list(month: string): Observable<Budget[]> {
    const params = new HttpParams().set('month', toApiMonth(month));
    return this.http.get<Budget[]>(this.url, { params });
  }

  /** Uma linha por (categoria, mês): chamar de novo atualiza o limite. */
  upsert(payload: UpsertBudgetPayload): Observable<Budget> {
    return this.http.post<Budget>(this.url, payload);
  }

  remove(id: string): Observable<unknown> {
    return this.http.delete(`${this.url}/${id}`);
  }
}
