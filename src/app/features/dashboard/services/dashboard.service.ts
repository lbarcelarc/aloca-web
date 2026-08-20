import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { DashboardSummary } from '../../../core/models/dashboard.models';

/**
 * Números da tela Início: patrimônio, composição por classe e o fiscal do mês
 * anterior, numa resposta só.
 *
 * Substituiu o `GET /ai-insights/summary` como fonte dos números, pouco antes
 * de aquele módulo ser removido do produto — foi para isso que a extração
 * existiu: a remoção do LLM não podia derrubar o patrimônio junto. Aqui não há
 * chamada de modelo nem token gasto.
 */
@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);

  summary(): Observable<DashboardSummary> {
    return this.http.get<DashboardSummary>(`${environment.apiUrl}/dashboard/summary`);
  }
}
