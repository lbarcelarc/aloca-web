import { Injectable, signal } from '@angular/core';

/** Depois de quanto tempo avisamos que a demora é esperada. */
const SLOW_REQUEST_MS = 5_000;

/**
 * Acompanha as requisições em voo para o app conseguir explicar o cold start.
 *
 * A API roda no free tier do Render e hiberna após ~15 min de inatividade: a
 * primeira chamada da sessão pode levar 50s ou mais. Por isso nenhuma
 * requisição recebe `timeout()` — só avisamos o usuário quando a espera passa
 * de 5 segundos.
 */
@Injectable({ providedIn: 'root' })
export class RequestStatusService {
  private pending = 0;
  private slowTimer: ReturnType<typeof setTimeout> | null = null;

  /** Há requisição em voo há mais de 5 segundos. */
  readonly isSlow = signal(false);

  private readonly writes = signal(0);

  /**
   * Há ESCRITA em voo.
   *
   * Separado do contador geral porque só a escrita impede a recarga
   * automática da versão nova: abortar um `GET` custa uma releitura, abortar
   * um `POST` deixa quem clicou sem saber se aconteceu.
   */
  readonly hasPendingWrite = signal(false);

  start(write = false): void {
    if (write) {
      this.writes.update((n) => n + 1);
      this.hasPendingWrite.set(true);
    }
    this.pending += 1;
    if (this.pending === 1 && this.slowTimer === null) {
      this.slowTimer = setTimeout(() => this.isSlow.set(true), SLOW_REQUEST_MS);
    }
  }

  finish(write = false): void {
    if (write) {
      this.writes.update((n) => Math.max(0, n - 1));
      this.hasPendingWrite.set(this.writes() > 0);
    }
    this.pending = Math.max(0, this.pending - 1);
    if (this.pending > 0) return;
    if (this.slowTimer !== null) {
      clearTimeout(this.slowTimer);
      this.slowTimer = null;
    }
    this.isSlow.set(false);
  }
}
