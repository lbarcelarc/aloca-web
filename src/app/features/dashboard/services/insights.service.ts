import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { InsightsSummary } from '../../../core/models/dashboard.models';

/**
 * Resumo do patrimônio. É o único endpoint que agrega patrimônio e composição
 * por classe — ver `dashboard.models.ts`.
 *
 * O texto do LLM é OPCIONAL e sai caro: sem `includeInsight=true` a API
 * responde só os números, em ~200 ms e sem gastar token nenhum. Por isso o
 * dashboard carrega sem o parâmetro e só pede o texto quando a pessoa clica.
 */
@Injectable({ providedIn: 'root' })
export class InsightsService {
  private readonly http = inject(HttpClient);

  summary(options: { withInsight?: boolean } = {}): Observable<InsightsSummary> {
    // O valor vai como string porque a API declara o enum 'true' | 'false'.
    const params = options.withInsight ? new HttpParams().set('includeInsight', 'true') : undefined;
    return this.http.get<InsightsSummary>(`${environment.apiUrl}/ai-insights/summary`, { params });
  }
}
