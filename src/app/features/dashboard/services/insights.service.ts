import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { InsightsSummary } from '../../../core/models/insights.models';

/**
 * Texto interpretativo gerado por LLM, e só ele.
 *
 * Este serviço existia também para trazer os números do dashboard; não é mais
 * o caso — quem os traz é `DashboardService`. Aqui sobrou a única coisa que a
 * API de insights faz e nenhuma outra faz: escrever o texto.
 *
 * Por isso `includeInsight=true` vai SEMPRE: sem o parâmetro a API responde
 * apenas os números, que esta chamada não vem buscar. O valor vai como string
 * porque a API declara o enum `'true' | 'false'`.
 *
 * O módulo `ai-insights` será removido da API. Quando for, este arquivo sai
 * com o bloco de leitura — e os números da tela não sentem.
 */
@Injectable({ providedIn: 'root' })
export class InsightsService {
  private readonly http = inject(HttpClient);

  insight(): Observable<InsightsSummary> {
    const params = new HttpParams().set('includeInsight', 'true');
    return this.http.get<InsightsSummary>(`${environment.apiUrl}/ai-insights/summary`, { params });
  }
}
