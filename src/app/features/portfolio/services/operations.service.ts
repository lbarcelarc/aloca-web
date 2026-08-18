import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  CreateOperationPayload,
  Operation,
  OperationFilters,
} from '../../../core/models/portfolio.models';

@Injectable({ providedIn: 'root' })
export class OperationsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/operations`;

  list(filters: OperationFilters = {}): Observable<Operation[]> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value) params = params.set(key, value);
    }
    return this.http.get<Operation[]>(this.url, { params });
  }

  create(payload: CreateOperationPayload): Observable<Operation> {
    return this.http.post<Operation>(this.url, payload);
  }

  remove(id: string): Observable<unknown> {
    return this.http.delete(`${this.url}/${id}`);
  }
}
