import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  Asset,
  CreateAssetPayload,
  UpdateAssetPayload,
} from '../../../core/models/portfolio.models';

@Injectable({ providedIn: 'root' })
export class AssetsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/assets`;

  private readonly assetsSignal = signal<Asset[]>([]);
  readonly assets = this.assetsSignal.asReadonly();

  list(): Observable<Asset[]> {
    return this.http.get<Asset[]>(this.url).pipe(tap((assets) => this.assetsSignal.set(assets)));
  }

  create(payload: CreateAssetPayload): Observable<Asset> {
    return this.http
      .post<Asset>(this.url, payload)
      .pipe(tap((created) => this.assetsSignal.update((all) => [...all, created])));
  }

  /** Só nome e moeda: ticker e classe são imutáveis na API. */
  update(id: string, payload: UpdateAssetPayload): Observable<Asset> {
    return this.http
      .patch<Asset>(`${this.url}/${id}`, payload)
      .pipe(
        tap((updated) =>
          this.assetsSignal.update((all) => all.map((item) => (item.id === id ? updated : item))),
        ),
      );
  }

  remove(id: string): Observable<unknown> {
    return this.http
      .delete(`${this.url}/${id}`)
      .pipe(tap(() => this.assetsSignal.update((all) => all.filter((item) => item.id !== id))));
  }
}
