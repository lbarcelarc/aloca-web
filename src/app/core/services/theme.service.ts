import { Injectable, effect, signal } from '@angular/core';

export type ThemePreference = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'aloca:theme';
const ORDER: ThemePreference[] = ['system', 'light', 'dark'];

const LABELS: Record<ThemePreference, string> = {
  system: 'Tema do sistema',
  light: 'Tema claro',
  dark: 'Tema escuro',
};

/**
 * Preferência de tema.
 *
 * `system` é o padrão e não escreve nada no `<html>` — quem decide é a media
 * query `prefers-color-scheme` do CSS. Escolher claro ou escuro grava
 * `data-theme` no elemento raiz, e é isso que sobrepõe a preferência do
 * sistema (ver `_tokens.scss`).
 *
 * O valor persiste em `localStorage`; leitura e escrita são defensivas porque
 * navegador em modo restrito pode lançar ao acessar o storage, e tema é a
 * última coisa que deveria derrubar a aplicação.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly preferenceSignal = signal<ThemePreference>(read());
  readonly preference = this.preferenceSignal.asReadonly();

  constructor() {
    effect(() => apply(this.preferenceSignal()));
  }

  set(preference: ThemePreference): void {
    this.preferenceSignal.set(preference);
    write(preference);
  }

  /** Ciclo do botão do cabeçalho: sistema → claro → escuro → sistema. */
  cycle(): void {
    const next = ORDER[(ORDER.indexOf(this.preferenceSignal()) + 1) % ORDER.length];
    this.set(next);
  }

  label(preference = this.preferenceSignal()): string {
    return LABELS[preference];
  }
}

function apply(preference: ThemePreference): void {
  const root = document?.documentElement;
  if (!root) return;
  if (preference === 'system') {
    root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', preference);
  }
}

function read(): ThemePreference {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'system';
  } catch {
    return 'system';
  }
}

function write(preference: ThemePreference): void {
  try {
    localStorage.setItem(STORAGE_KEY, preference);
  } catch {
    // Storage indisponível (modo restrito): o tema vale para esta sessão.
  }
}
