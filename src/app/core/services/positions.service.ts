import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Position } from '../models/portfolio.models';

/**
 * Mora em `core/` pelo mesmo motivo de `CustodiansService`: carteira e a tela
 * de posições consomem a mesma lista — a carteira precisa dela para montar o
 * próprio conteúdo, já que `/wallets/assignments` só devolve os ids do par
 * ativo+custodiante.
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
