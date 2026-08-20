import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Position } from '../models/portfolio.models';

/**
 * Mora em `core/`, e não na feature de portfolio, pelo mesmo motivo de
 * `CustodiansService`: posição é leitura de domínio, não de tela. Hoje o único
 * consumidor é a tela de posições — antes havia um segundo, a tela de
 * carteiras (potes), que saiu do produto.
 */
@Injectable({ providedIn: 'root' })
export class PositionsService {
  private readonly http = inject(HttpClient);

  /** Posições consolidadas (ativo + custodiante), já com quantidade e preço médio. */
  list(includeZero = false): Observable<Position[]> {
    const params = includeZero ? new HttpParams().set('includeZero', 'true') : undefined;
    return this.http.get<Position[]>(`${environment.apiUrl}/portfolio/positions`, {
      params,
    });
  }
}
