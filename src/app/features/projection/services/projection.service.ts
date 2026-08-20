import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { CompoundProjection } from '../../../core/models/projection.models';

@Injectable({ providedIn: 'root' })
export class ProjectionService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/projection`;

  /** Juros compostos sobre o patrimônio atual, com aporte mensal constante. */
  compound(
    monthlyContribution: string,
    annualReturnRate: string,
    months: number,
  ): Observable<CompoundProjection> {
    const params = new HttpParams()
      .set('monthlyContribution', monthlyContribution)
      .set('annualReturnRate', annualReturnRate)
      .set('months', months);
    return this.http.get<CompoundProjection>(`${this.url}/simulate`, { params });
  }
}
