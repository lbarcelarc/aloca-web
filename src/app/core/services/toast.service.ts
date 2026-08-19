import { Injectable, signal } from '@angular/core';

export type ToastTone = 'neutral' | 'positive' | 'negative';

export interface Toast {
  id: number;
  text: string;
  tone: ToastTone;
}

const DEFAULT_DURATION = 5000;

/**
 * Avisos passageiros de ação concluída.
 *
 * Deliberadamente NÃO substitui as mensagens de erro dentro dos formulários:
 * erro de validação precisa ficar ao lado do campo, e erro de recusa da API
 * precisa continuar na tela enquanto o usuário decide o que fazer. Toast é
 * para confirmação de coisa que deu certo e já saiu da vista.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly list = signal<Toast[]>([]);
  readonly toasts = this.list.asReadonly();
  private sequence = 0;

  show(text: string, tone: ToastTone = 'neutral', duration = DEFAULT_DURATION): void {
    const id = ++this.sequence;
    this.list.update((all) => [...all, { id, text, tone }]);
    if (duration > 0) {
      setTimeout(() => this.dismiss(id), duration);
    }
  }

  dismiss(id: number): void {
    this.list.update((all) => all.filter((toast) => toast.id !== id));
  }
}
