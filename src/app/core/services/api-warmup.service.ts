import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';

/**
 * A JANELA EM QUE A API PODE ESTAR HIBERNANDO.
 *
 * A API roda no free tier do Render, que hiberna após ~15 min de
 * inatividade — a primeira chamada depois disso leva 50s ou mais. Existe um
 * cron que a mantém acordada, mas ele só roda das **07:00 às 23:00**: fora
 * dessa faixa a hibernação volta a ser o estado normal.
 *
 * ⚠️ A hora é a LOCAL do aparelho, e é a certa aqui: o cron é operado no
 * fuso do produto e quem lê a mensagem está no mesmo. Não vale a pena
 * converter — errar a faixa por uma hora muda a redação de um aviso, não o
 * comportamento do app.
 */
const CRON_INICIO = 7;
const CRON_FIM = 23;

export function dentroDaJanelaDoCron(agora = new Date()): boolean {
  const hora = agora.getHours();
  return hora >= CRON_INICIO && hora < CRON_FIM;
}

/**
 * Acorda a API antes de o usuário precisar dela.
 *
 * ⚠️ **O GANHO É DE PERCEPÇÃO, e ele é grande justamente porque o custo é
 * zero.** Sem isto, a sequência é: a pessoa abre o app, digita, envia o
 * login — e SÓ ENTÃO a hibernação começa a acabar, com ela olhando para um
 * spinner. Disparando na partida, a espera acontece enquanto ela digita, que
 * é tempo que já ia passar de qualquer jeito.
 *
 * ⚠️ **É `fetch` cru, e não `HttpClient`, de propósito.** Passando pelos
 * interceptors, esta chamada entraria no `RequestStatusService` e faria a
 * faixa de cold start aparecer na tela de login sem que ninguém estivesse
 * esperando por nada — o aviso existe para explicar uma espera do usuário,
 * não uma do app. `keepalive` para ela não ser cancelada se a navegação
 * acontecer antes de a resposta voltar, e o erro é engolido: 404, 401 ou
 * rede fora dão no mesmo, porque o que acorda o servidor é a requisição
 * CHEGAR, não a resposta ser útil.
 */
@Injectable({ providedIn: 'root' })
export class ApiWarmupService {
  constructor() {
    // Fora da janela do cron a hibernação é provável; dentro dela a chamada é
    // barata e cobre o caso de o cron ter falhado.
    void this.aquece();
  }

  private async aquece(): Promise<void> {
    try {
      await fetch(`${environment.apiUrl}/`, {
        method: 'GET',
        keepalive: true,
        cache: 'no-store',
      });
    } catch {
      // Silêncio é o comportamento certo: ninguém está esperando por isto.
    }
  }
}
