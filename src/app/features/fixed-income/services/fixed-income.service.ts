import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  CreateApplicationPayload,
  FixedIncomeApplication,
  RedemptionSimulation,
} from '../../../core/models/fixed-income.models';

@Injectable({ providedIn: 'root' })
export class FixedIncomeService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/fixed-income/applications`;

  list(): Observable<FixedIncomeApplication[]> {
    return this.http.get<FixedIncomeApplication[]>(this.url);
  }

  create(payload: CreateApplicationPayload): Observable<FixedIncomeApplication> {
    return this.http.post<FixedIncomeApplication>(this.url, payload);
  }

  /** Só aplicação ATIVA pode ser excluída; a API recusa a resgatada com 400. */
  remove(id: string): Observable<unknown> {
    return this.http.delete(`${this.url}/${id}`);
  }

  /**
   * Simula sem persistir. É `POST` por causa do corpo, mas não altera nada —
   * daí ser seguro chamar para montar o valor de hoje de cada aplicação ativa.
   *
   * Cuidado: a API **aceita simular uma aplicação já RESGATADA** e devolve
   * números como se ela seguisse rendendo (ver CLAUDE.md, bugs conhecidos).
   * Quem chama precisa filtrar por status — este serviço não esconde o
   * comportamento da API, só o documenta.
   */
  simulate(id: string, redemptionDate: string): Observable<RedemptionSimulation> {
    return this.http.post<RedemptionSimulation>(`${this.url}/${id}/simulate-redemption`, {
      redemptionDate,
    });
  }

  /** Irreversível: persiste os valores e muda o status para RESGATADA. */
  redeem(id: string, redemptionDate: string): Observable<FixedIncomeApplication> {
    return this.http.post<FixedIncomeApplication>(`${this.url}/${id}/redeem`, { redemptionDate });
  }
}
