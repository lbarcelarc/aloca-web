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

  start(): void {
    this.pending += 1;
    if (this.pending === 1 && this.slowTimer === null) {
      this.slowTimer = setTimeout(() => this.isSlow.set(true), SLOW_REQUEST_MS);
    }
  }

  finish(): void {
    this.pending = Math.max(0, this.pending - 1);
    if (this.pending > 0) return;
    if (this.slowTimer !== null) {
      clearTimeout(this.slowTimer);
      this.slowTimer = null;
    }
    this.isSlow.set(false);
  }
}
