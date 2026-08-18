import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TransferPositionPayload, Wallet, WalletAssignment } from '../models/wallet.models';

/**
 * Carteiras. Mora em `core/` pelo mesmo motivo de `CustodiansService` e
 * `PositionsService`: além das telas da própria feature, o cadastro de renda
 * fixa precisa da lista para escolher onde a aplicação entra.
 *
 * A lista fica num signal porque o destino da transferência e aquele cadastro
 * consultam a mesma coisa.
 */
@Injectable({ providedIn: 'root' })
export class WalletsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/wallets`;

  private readonly walletsSignal = signal<Wallet[]>([]);
  readonly wallets = this.walletsSignal.asReadonly();

  private loaded = false;

  /**
   * A API devolve a Principal primeiro; a ordem é preservada.
   *
   * `includeTotals` é opt-in **na API por um motivo**: com o param, cada
   * chamada replaya o ledger inteiro para reconstruir as posições. Só quem
   * exibe o total pede — o seletor de carteira do cadastro de renda fixa e a
   * lista de destino da transferência querem apenas nomes, e pagar esse sweep
   * neles seria desperdício.
   */
  list(includeTotals = false): Observable<Wallet[]> {
    const params = includeTotals ? new HttpParams().set('includeTotals', 'true') : undefined;
    return this.http.get<Wallet[]>(this.url, { params }).pipe(
      tap((wallets) => {
        this.walletsSignal.set(wallets);
        this.loaded = true;
      }),
    );
  }

  /** Carrega só os nomes, para quem precisa escolher uma carteira. */
  ensureLoaded(): void {
    if (this.loaded) return;
    this.list().subscribe({ error: () => undefined });
  }

  create(name: string): Observable<Wallet> {
    return this.http
      .post<Wallet>(this.url, { name })
      .pipe(tap((created) => this.walletsSignal.update((all) => [...all, created])));
  }

  rename(id: string, name: string): Observable<Wallet> {
    return this.http
      .patch<Wallet>(`${this.url}/${id}`, { name })
      .pipe(
        tap((updated) =>
          this.walletsSignal.update((all) => all.map((item) => (item.id === id ? updated : item))),
        ),
      );
  }

  /**
   * Só carteira vazia. A API recusa com 409 quando ainda há conteúdo e com 400
   * na Principal — a UI evita os dois casos antes de chegar aqui.
   */
  remove(id: string): Observable<unknown> {
    return this.http
      .delete(`${this.url}/${id}`)
      .pipe(tap(() => this.walletsSignal.update((all) => all.filter((item) => item.id !== id))));
  }

  assignments(walletId?: string): Observable<WalletAssignment[]> {
    const params = walletId ? new HttpParams().set('walletId', walletId) : undefined;
    return this.http.get<WalletAssignment[]>(`${this.url}/assignments`, { params });
  }

  /**
   * Troca de rótulo: a posição inteira passa a pertencer a outra carteira.
   * Não cria operação, não é evento tributável, não altera quantidade nem
   * preço médio.
   */
  transferPosition(payload: TransferPositionPayload): Observable<WalletAssignment> {
    return this.http.post<WalletAssignment>(`${this.url}/transfer-position`, payload);
  }
}
