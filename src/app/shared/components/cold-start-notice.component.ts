import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RequestStatusService } from '../../core/services/request-status.service';
import { dentroDaJanelaDoCron } from '../../core/services/api-warmup.service';

/**
 * Aviso exibido quando alguma requisição passa de 5 segundos.
 *
 * ⚠️ **A MENSAGEM DEPENDE DA HORA, e a razão é que a causa depende da hora.**
 * Existe um cron que mantém a API acordada das 07:00 às 23:00. Dentro dessa
 * faixa, uma espera longa NÃO é hibernação — é rede lenta ou a API sob carga,
 * e prometer "até um minuto" ali assustaria à toa. Fora dela, a hibernação do
 * free tier do Render é a explicação provável, e aí a espera é mesmo de ~50
 * segundos.
 *
 * O texto antigo era um só — "Conectando ao servidor... aguarde alguns
 * instantes" — e ele erra nos dois sentidos: sub-promete numa espera de 50s
 * (quem lê "alguns instantes" e espera um minuto conclui que travou) e
 * super-explica numa de 6s.
 *
 * A hora é lida na RENDERIZAÇÃO, e não guardada: o aviso é efêmero, e uma
 * sessão aberta atravessando as 23:00 deve passar a dizer a outra coisa.
 */
@Component({
  selector: 'app-cold-start-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cold-start-notice.component.html',
  styleUrl: './cold-start-notice.component.scss',
})
export class ColdStartNoticeComponent {
  protected readonly status = inject(RequestStatusService);

  /**
   * `computed` sobre `isSlow` para reavaliar a hora a cada vez que o aviso
   * aparece — dentro de uma mesma espera ele não muda, e não precisa.
   */
  protected readonly hibernando = computed(() => this.status.isSlow() && !dentroDaJanelaDoCron());
}
