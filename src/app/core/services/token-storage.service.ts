import { Injectable, signal } from '@angular/core';
import { AuthSession } from '../models/auth.models';
import { toId } from '../../shared/format/id';

const STORAGE_KEY = 'aloca.auth';

/**
 * Persistência da sessão no cliente.
 *
 * Decisão: `localStorage` para access e refresh token.
 *  - A API entrega os dois tokens no corpo JSON e não seta cookie nenhum
 *    (confirmado no Swagger), então cookie `httpOnly` — a opção realmente
 *    segura — exigiria mudança no backend. Fica como migração futura.
 *  - Trade-off aceito: um XSS na SPA lê a sessão inteira. Mitigações: nada de
 *    `innerHTML`/`bypassSecurityTrust*`, e `logout` revoga o refresh token no
 *    servidor, não só apaga o registro local.
 *  - O access token também é persistido (e não só o refresh) para evitar um
 *    `POST /auth/refresh` a cada reload — com o cold start de até 50s do
 *    Render, esse roundtrip extra seria bem sentido.
 *
 * O evento `storage` mantém as abas em sincronia: quando uma aba renova ou
 * encerra a sessão, as outras enxergam o novo par de tokens na hora.
 */
@Injectable({ providedIn: 'root' })
export class TokenStorageService {
  private readonly staleSignal = signal(false);

  /**
   * A sessão guardada era de ANTES da migração de ids e foi descartada.
   *
   * Existe para a tela de login poder dizer o que aconteceu. Sem isso, quem
   * estava logado seria deslogado sem explicação — e "entre de novo" sem
   * motivo é indistinguível de defeito.
   */
  readonly discardedStaleSession = this.staleSignal.asReadonly();

  private readonly sessionSignal = signal<AuthSession | null>(this.read());

  /** Sessão corrente, reativa a mudanças feitas em qualquer aba. */
  readonly session = this.sessionSignal.asReadonly();

  constructor() {
    window.addEventListener('storage', (event) => {
      if (event.key !== null && event.key !== STORAGE_KEY) return;
      // `key === null` acontece em `localStorage.clear()` de outra aba.
      this.sessionSignal.set(this.read());
    });
  }

  /**
   * Lê direto do storage, sem passar pelo signal (usado dentro do lock).
   *
   * ---
   * SESSÃO DE ANTES DA MIGRAÇÃO DE IDS É DESCARTADA AQUI
   *
   * Os ids da API viraram inteiros, e o `sub` do JWT junto: todo token
   * emitido antes disso é inválido do outro lado, e o refresh token também
   * não existe mais. A sessão guardada aponta para nada.
   *
   * Dá para saber isso SEM ida ao servidor: o `user.id` gravado é um uuid, e
   * `toId` responde `null` para ele. Descartar na leitura troca uma rajada de
   * 401 (uma por bloco da tela, cada um com sua mensagem de erro) por uma ida
   * limpa ao login. É fluxo esperado de uma migração, não falha.
   *
   * A checagem é de FORMATO, não de validade: token válido continua sendo
   * assunto do servidor. Aqui só sai o que comprovadamente não pode servir.
   */
  read(): AuthSession | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AuthSession;
      if (!parsed?.accessToken || !parsed?.refreshToken) return null;
      if (toId(parsed.user?.id) === null) {
        localStorage.removeItem(STORAGE_KEY);
        this.staleSignal.set(true);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  save(session: AuthSession): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    this.sessionSignal.set(session);
  }

  clear(): void {
    localStorage.removeItem(STORAGE_KEY);
    this.sessionSignal.set(null);
  }
}
