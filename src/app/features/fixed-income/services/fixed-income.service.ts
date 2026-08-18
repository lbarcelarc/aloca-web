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
   * Só vale para aplicação ATIVA: a API recusa com 400 a simulação de uma já
   * resgatada, que está encerrada e não rende mais.
   */
  simulate(id: string, redemptionDate: string): Observable<RedemptionSimulation> {
    return this.http.post<RedemptionSimulation>(`${this.url}/${id}/simulate-redemption`, {
      redemptionDate,
    });
  }

  /**
   * Move a aplicação para outra carteira. Mesma semântica da transferência de
   * posição: troca de rótulo organizacional, não evento financeiro — não
   * altera rendimento, IOF, IR nem a apuração fiscal.
   *
   * Só vale para aplicação ATIVA: a API recusa a resgatada com 400.
   */
  transferWallet(id: string, targetWalletId: string): Observable<FixedIncomeApplication> {
    return this.http.post<FixedIncomeApplication>(`${this.url}/${id}/transfer-wallet`, {
      targetWalletId,
    });
  }

  /** Irreversível: persiste os valores e muda o status para RESGATADA. */
  redeem(id: string, redemptionDate: string): Observable<FixedIncomeApplication> {
    return this.http.post<FixedIncomeApplication>(`${this.url}/${id}/redeem`, { redemptionDate });
  }
}
