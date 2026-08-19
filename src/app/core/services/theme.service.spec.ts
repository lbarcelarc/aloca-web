import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ThemeService } from './theme.service';

/**
 * O jsdom do runner não traz um `localStorage` completo (`clear` não existe),
 * então o teste instala um dublê em memória. O serviço já lida com storage
 * indisponível por conta própria — ver o try/catch dele.
 */
function fakeStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key: string) => data.get(key) ?? null,
    key: (index: number) => [...data.keys()][index] ?? null,
    removeItem: (key: string) => void data.delete(key),
    setItem: (key: string, value: string) => void data.set(key, value),
  } as Storage;
}

describe('ThemeService', () => {
  let service: ThemeService;

  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: fakeStorage(),
      configurable: true,
      writable: true,
    });
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    TestBed.configureTestingModule({});
    service = TestBed.inject(ThemeService);
    TestBed.tick();
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('começa em "sistema" e não marca nada no html', () => {
    // Sem data-theme, quem decide é o prefers-color-scheme do CSS.
    expect(service.preference()).toBe('system');
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
  });

  it('escolha explícita sobrepõe a preferência do sistema', () => {
    service.set('dark');
    TestBed.tick();

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    service.set('light');
    TestBed.tick();

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('voltar para "sistema" devolve a decisão ao CSS', () => {
    service.set('dark');
    TestBed.tick();
    service.set('system');
    TestBed.tick();

    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
  });

  it('cicla sistema → claro → escuro → sistema', () => {
    service.cycle();
    expect(service.preference()).toBe('light');
    service.cycle();
    expect(service.preference()).toBe('dark');
    service.cycle();
    expect(service.preference()).toBe('system');
  });

  it('persiste a escolha entre sessões', () => {
    service.set('dark');

    expect(localStorage.getItem('aloca:theme')).toBe('dark');

    // Um segundo TestBed lê o que ficou guardado.
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const outro = TestBed.inject(ThemeService);

    expect(outro.preference()).toBe('dark');
  });

  it('descreve o modo atual para o rótulo do botão', () => {
    expect(service.label('system')).toBe('Tema do sistema');
    expect(service.label('dark')).toBe('Tema escuro');
  });
});
