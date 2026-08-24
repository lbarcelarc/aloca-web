import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';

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
 * A recarga é DECISÃO DE QUEM USA, nunca automática: este app tem formulário
 * de lançamento e de importação, e recarregar sozinho no meio de um deles
 * jogaria fora o que a pessoa digitou. O aviso fica na tela até ser atendido
 * ou dispensado — não é toast, que some no tempo e levaria a única ação
 * embora junto.
 *
 * `SwUpdate` é opcional na injeção porque em desenvolvimento o service worker
 * não é registrado (`enabled: !isDevMode()`), e em teste ele não é provido.
 */
@Injectable({ providedIn: 'root' })
export class AppUpdateService {
  private readonly updates = inject(SwUpdate, { optional: true });
  private readonly document = inject(DOCUMENT);

  private readonly pending = signal(false);
  /** Há uma versão baixada e pronta, esperando recarga. */
  readonly available = this.pending.asReadonly();

  private lastCheck = 0;

  constructor() {
    if (!this.updates?.isEnabled) return;

    this.updates.versionUpdates.subscribe((event) => {
      // `VERSION_READY` é o único que interessa: a versão já BAIXOU e está
      // pronta para ativar. Anunciar em `VERSION_DETECTED` ofereceria recarga
      // antes de os arquivos existirem, e a recarga voltaria na versão velha.
      if (event.type === 'VERSION_READY') this.pending.set(true);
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

  /** Ativa a versão baixada e recarrega — sempre a pedido, nunca sozinho. */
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
