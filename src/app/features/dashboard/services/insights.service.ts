import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { InsightsSummary } from '../../../core/models/dashboard.models';

/**
 * Resumo do patrimônio com leitura interpretativa. É o único endpoint que
 * agrega patrimônio e composição — ver `dashboard.models.ts`.
 */
@Injectable({ providedIn: 'root' })
export class InsightsService {
  private readonly http = inject(HttpClient);

  summary(): Observable<InsightsSummary> {
    return this.http.get<InsightsSummary>(`${environment.apiUrl}/ai-insights/summary`);
  }
}
