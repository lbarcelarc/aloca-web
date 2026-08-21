import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AuthState } from '../../state/auth.state';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';
import { AttentionBlockComponent } from './blocks/attention-block.component';
import { BalanceBlockComponent } from './blocks/balance-block.component';
import { MonthBlockComponent } from './blocks/month-block.component';
import { StartBlockComponent } from './blocks/start-block.component';
import { PatrimonyBlockComponent } from './blocks/patrimony-block.component';
import { DashboardStore } from './dashboard.store';

/**
 * Primeira tela depois do login, e a única que cruza módulos.
 *
 * A ordem dos blocos é a tese da tela: primeiro o saldo em conta — o dinheiro
 * que existe agora —, depois o patrimônio investido, depois o mês corrente e,
 * por último, o que pede ação.
 *
 * SALDO E PATRIMÔNIO NÃO SE SOMAM, e ficam em blocos separados por isso: um é
 * o que dá para gastar hoje, o outro é o que está aplicado. Um total único
 * esconderia as duas respostas atrás de uma terceira que ninguém faz.
 *
 * Numa conta que ainda não tem nada, o terceiro lugar é dos primeiros passos:
 * é o único momento em que a tela orienta em vez de informar.
 *
 * Ficou de fora, de propósito: gráficos de projeção, lista de posições e
 * últimas transações. Tudo isso está a um clique, e aqui só competiria pela
 * atenção.
 *
 * O store é provido aqui, não em `root`: o estado morre com a tela, e voltar
 * ao dashboard recarrega em vez de mostrar número velho.
 */
@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [DashboardStore],
  imports: [
    ColdStartNoticeComponent,
    BalanceBlockComponent,
    PatrimonyBlockComponent,
    MonthBlockComponent,
    StartBlockComponent,
    AttentionBlockComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
  protected readonly state = inject(AuthState);
  protected readonly store = inject(DashboardStore);

  constructor() {
    // Chamadas em paralelo, cada uma dona do seu bloco: uma falha isolada
    // não apaga os blocos que já responderam.
    this.store.loadAll();
  }
}
