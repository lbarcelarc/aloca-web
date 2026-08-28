import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { UnsavedWorkService } from './unsaved-work.service';

/** Intervalo mínimo entre duas checagens disparadas por foco. */
const CHECK_THROTTLE_MS = 15 * 60 * 1000;

/**
 * Versão nova disponível.
 *
 * O SERVICE WORKER CACHEIA A CASCA, e essa era a ponta solta: ele guarda
 * `index.html`, o CSS e o JS, serve o que já tem e só troca de versão num
 * carregamento POSTERIOR ao download da nova. Sem ninguém escutando o
 * `SwUpdate`, quem já tinha o app aberto — ou quem só volta à aba — continuava
 * no build anterior sem nada dizer que havia outro. Publicar deixava de ser o
 * mesmo que entregar.
 *
 * A RECARGA ACONTECE SOZINHA QUANDO NÃO HÁ O QUE PERDER, e só então.
 *
 * A versão anterior deixava sempre para o usuário, e o preço apareceu em três
 * conferências seguidas nesta sessão: o worker serve a casca cacheada, a aba
 * aberta segue no build antigo, e quem confere um deploy mede a versão velha
 * achando que mediu a nova. Publicar continuava não sendo o mesmo que
 * entregar — só que agora o enganado era quem publicou.
 *
 * Quem decide se há o que perder é o `UnsavedWorkService`, e o critério NÃO é
 * uma lista de telas: são provas de DOM e de interação, que valem para tela
 * que ainda não existe. Ver o docblock dele.
 *
 * Havendo o que perder, o comportamento é o de antes: a faixa fica na tela
 * até ser atendida ou dispensada — não é toast, que some no tempo e levaria a
 * única ação embora junto. A decisão é tomada UMA VEZ, quando a versão fica
 * pronta: recarregar mais tarde, no meio de outra coisa, seria a surpresa que
 * este serviço existe para evitar.
 *
 * `SwUpdate` é opcional na injeção porque em desenvolvimento o service worker
 * não é registrado (`enabled: !isDevMode()`), e em teste ele não é provido.
 */
@Injectable({ providedIn: 'root' })
export class AppUpdateService {
  private readonly updates = inject(SwUpdate, { optional: true });
  private readonly document = inject(DOCUMENT);

  private readonly unsaved = inject(UnsavedWorkService);

  private readonly pending = signal(false);
  /** Há uma versão baixada e pronta, esperando recarga. */
  readonly available = this.pending.asReadonly();

  private readonly blockedBy = signal<string | null>(null);
  /**
   * O que impediu a recarga automática — `dialogo`, `formulario`, `interacao`
   * ou `escrita`. Não vai para a tela: existe para quem for investigar por
   * que a faixa apareceu em vez de a recarga acontecer sozinha.
   */
  readonly blockedReason = this.blockedBy.asReadonly();

  private lastCheck = 0;

  constructor() {
    if (!this.updates?.isEnabled) return;

    this.updates.versionUpdates.subscribe((event) => {
      // `VERSION_READY` é o único que interessa: a versão já BAIXOU e está
      // pronta para ativar. Anunciar em `VERSION_DETECTED` ofereceria recarga
      // antes de os arquivos existirem, e a recarga voltaria na versão velha.
      if (event.type !== 'VERSION_READY') return;

      const motivo = this.unsaved.reason();
      if (motivo === null) {
        void this.reload();
        return;
      }
      // Há trabalho na tela: a faixa entra e a recarga espera o clique.
      this.blockedBy.set(motivo);
      this.pending.set(true);
    });

    /**
     * Estado irrecuperável: o cache do service worker quebrou e ele não
     * consegue mais servir a versão que prometeu. Recarregar é a saída, e
     * fingir que está tudo bem deixaria o app servindo pedaço faltando.
     */
    this.updates.unrecoverable.subscribe(() => this.pending.set(true));

    /**
     * O Angular checa atualização no carregamento. Quem deixa a aba aberta o
     * dia inteiro nunca teria outro carregamento — daí a checagem ao voltar
     * o foco, limitada para não virar requisição a cada troca de aba.
     */
    this.document.addEventListener('visibilitychange', () => {
      if (this.document.visibilityState === 'visible') void this.check();
    });
  }

  private async check(): Promise<void> {
    if (!this.updates?.isEnabled) return;
    const now = Date.now();
    if (now - this.lastCheck < CHECK_THROTTLE_MS) return;
    this.lastCheck = now;
    try {
      await this.updates.checkForUpdate();
    } catch {
      // Sem rede ou sem servidor: a próxima visita tenta de novo. Falhar em
      // conferir versão não é assunto de quem está usando o app.
    }
  }

  /** Dispensa o aviso; a versão nova continua valendo no próximo carregamento. */
  dismiss(): void {
    this.pending.set(false);
  }

  /** Ativa a versão baixada e recarrega. */
  async reload(): Promise<void> {
    try {
      await this.updates?.activateUpdate();
    } catch {
      // Ativar pode falhar se o worker já trocou sozinho; a recarga abaixo
      // resolve os dois casos.
    }
    this.document.location.reload();
  }
}
