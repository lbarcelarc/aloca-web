import { Injectable, computed, signal } from '@angular/core';
import { User } from '../core/models/auth.models';

/**
 * Estado de autenticação compartilhado entre features, via signals.
 * Só o `AuthService` escreve aqui; o resto do app lê.
 */
@Injectable({ providedIn: 'root' })
export class AuthState {
  private readonly userSignal = signal<User | null>(null);
  private readonly authenticatedSignal = signal(false);

  readonly user = this.userSignal.asReadonly();
  readonly isAuthenticated = this.authenticatedSignal.asReadonly();
  readonly displayName = computed(() => this.userSignal()?.name ?? '');

  setAuthenticated(user: User | null): void {
    this.userSignal.set(user);
    this.authenticatedSignal.set(true);
  }

  patchUser(user: User): void {
    this.userSignal.set(user);
  }

  clear(): void {
    this.userSignal.set(null);
    this.authenticatedSignal.set(false);
  }
}
