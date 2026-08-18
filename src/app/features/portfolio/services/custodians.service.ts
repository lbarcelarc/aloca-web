import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { Custodian } from '../../../core/models/portfolio.models';

/**
 * Custodiantes (corretoras/exchanges). A lista fica num signal porque três
 * telas dependem dela — posições, operações e o próprio cadastro — e o cold
 * start do Render torna caro recarregar a cada navegação.
 */
@Injectable({ providedIn: 'root' })
export class CustodiansService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/custodians`;

  private readonly custodiansSignal = signal<Custodian[]>([]);
  readonly custodians = this.custodiansSignal.asReadonly();

  list(): Observable<Custodian[]> {
    return this.http
      .get<Custodian[]>(this.url)
      .pipe(tap((custodians) => this.custodiansSignal.set(custodians)));
  }

  create(name: string): Observable<Custodian> {
    return this.http
      .post<Custodian>(this.url, { name })
      .pipe(tap((created) => this.custodiansSignal.update((all) => [...all, created])));
  }

  update(id: string, name: string): Observable<Custodian> {
    return this.http
      .patch<Custodian>(`${this.url}/${id}`, { name })
      .pipe(
        tap((updated) =>
          this.custodiansSignal.update((all) =>
            all.map((item) => (item.id === id ? updated : item)),
          ),
        ),
      );
  }

  remove(id: string): Observable<unknown> {
    return this.http
      .delete(`${this.url}/${id}`)
      .pipe(tap(() => this.custodiansSignal.update((all) => all.filter((item) => item.id !== id))));
  }
}
