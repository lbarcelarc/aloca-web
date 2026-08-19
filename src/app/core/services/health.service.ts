import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface ApiHealth {
  status: string;
  uptimeSeconds: number;
  timestamp: string;
}

/**
 * `GET /health` — a única rota da API sem autenticação e sem banco.
 *
 * Serve à dúvida mais comum do free tier: "está lento ou está fora?". Uma
 * resposta demorada é hibernação (o serviço leva até ~50 s para acordar); um
 * erro é indisponibilidade de verdade.
 */
@Injectable({ providedIn: 'root' })
export class HealthService {
  private readonly http = inject(HttpClient);

  check(): Observable<ApiHealth> {
    return this.http.get<ApiHealth>(`${environment.apiUrl}/health`);
  }
}
