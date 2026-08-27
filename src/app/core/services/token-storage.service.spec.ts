import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { TokenStorageService } from './token-storage.service';

const CHAVE = 'aloca.auth';

/**
 * A sessão guardada é a quarta superfície onde a troca de uuid por inteiro
 * quebra em silêncio: o token e o `user.id` gravados apontam para um usuário
 * que não existe mais, e nada no tipo denuncia isso — `string` continua sendo
 * `string`.
 */
/**
 * O jsdom do runner não traz um `localStorage` completo (`clear` não existe),
 * então o teste instala um dublê em memória — mesmo padrão de
 * `theme.service.spec`.
 */
function fakeStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k: string) => data.get(k) ?? null,
    key: (i: number) => [...data.keys()][i] ?? null,
    removeItem: (k: string) => data.delete(k) as unknown as void,
    setItem: (k: string, v: string) => data.set(k, v) as unknown as void,
  };
}

describe('TokenStorageService', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: fakeStorage(),
      configurable: true,
      writable: true,
    });
    TestBed.resetTestingModule();
  });

  function comSessao(userId: unknown) {
    localStorage.setItem(
      CHAVE,
      JSON.stringify({
        accessToken: 'a.b.c',
        refreshToken: 'r.e.f',
        user: { id: userId, email: 'a@b.c', name: 'Lucas' },
      }),
    );
    return TestBed.inject(TokenStorageService);
  }

  it('mantém a sessão cujo id de usuário é inteiro', () => {
    const storage = comSessao(42);

    expect(storage.session()?.user.id).toBe(42);
    expect(storage.discardedStaleSession()).toBe(false);
    expect(localStorage.getItem(CHAVE)).not.toBeNull();
  });

  /**
   * Pelo negativo: a sessão de antes da migração não pode sobreviver. Se
   * sobrevivesse, a tela abriria "logada" e cada bloco tomaria 401 por conta
   * própria — uma mensagem de erro por bloco, para um estado que não é erro.
   */
  it('descarta a sessão gravada com uuid, sem ida ao servidor', () => {
    const storage = comSessao('3f1c2b7e-9a44-4d0e-8f2a-1c5b7e9a4400');

    expect(storage.session()).toBeNull();
    expect(storage.discardedStaleSession()).toBe(true);
    // Não basta ignorar: o registro morto sai do armazenamento, senão ele
    // seria reavaliado a cada carregamento.
    expect(localStorage.getItem(CHAVE)).toBeNull();
  });

  it('descarta id de usuário que não é id, qualquer que seja a forma', () => {
    for (const invalido of ['', 'abc', '4.2', null]) {
      Object.defineProperty(globalThis, 'localStorage', {
        value: fakeStorage(),
        configurable: true,
        writable: true,
      });
      TestBed.resetTestingModule();
      expect(comSessao(invalido).session(), JSON.stringify(invalido)).toBeNull();
    }
  });

  it('sem sessão guardada não anuncia descarte', () => {
    const storage = TestBed.inject(TokenStorageService);

    expect(storage.session()).toBeNull();
    // O aviso de "sua sessão expirou" só faz sentido para quem TINHA sessão.
    expect(storage.discardedStaleSession()).toBe(false);
  });
});
