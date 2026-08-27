import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CacheRegistry, ServerCache } from '../cache/server-cache';
import { Asset, CreateAssetPayload, UpdateAssetPayload } from '../models/portfolio.models';

/**
 * Ativos. Mora em `core/` pelo mesmo motivo dos demais cadastros de apoio:
 * mais de uma feature precisa resolver ticker e classe a partir de um
 * `assetId` solto — operações, posições e renda fixa entram por aí.
 */
@Injectable({ providedIn: 'root' })
export class AssetsService implements ServerCache {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/assets`;

  private readonly assetsSignal = signal<Asset[]>([]);
  readonly assets = this.assetsSignal.asReadonly();

  private loaded = false;

  constructor() {
    inject(CacheRegistry).register(this);
  }

  /**
   * Recarga disparada por qualquer escrita do app — ver `CacheRegistry`. A
   * importação da B3 cria ativo que não passou por esta tela.
   */
  refreshAfterWrite(): void {
    if (!this.loaded) return;
    this.list().subscribe({ error: () => undefined });
  }

  list(): Observable<Asset[]> {
    return this.http.get<Asset[]>(this.url).pipe(
      tap((assets) => {
        this.assetsSignal.set(assets);
        this.loaded = true;
      }),
    );
  }

  /** Evita refazer a chamada quando a lista só serve para resolver tickers. */
  ensureLoaded(): void {
    if (this.loaded) return;
    this.list().subscribe({ error: () => undefined });
  }

  create(payload: CreateAssetPayload): Observable<Asset> {
    return this.http
      .post<Asset>(this.url, payload)
      .pipe(tap((created) => this.assetsSignal.update((all) => [...all, created])));
  }

  /** Só nome e moeda: ticker e classe são imutáveis na API. */
  update(id: number, payload: UpdateAssetPayload): Observable<Asset> {
    return this.http
      .patch<Asset>(`${this.url}/${id}`, payload)
      .pipe(
        tap((updated) =>
          this.assetsSignal.update((all) => all.map((item) => (item.id === id ? updated : item))),
        ),
      );
  }

  remove(id: number): Observable<unknown> {
    return this.http
      .delete(`${this.url}/${id}`)
      .pipe(tap(() => this.assetsSignal.update((all) => all.filter((item) => item.id !== id))));
  }
}
