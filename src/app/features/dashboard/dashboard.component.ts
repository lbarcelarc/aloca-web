import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AuthState } from '../../state/auth.state';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';
import { AttentionBlockComponent } from './blocks/attention-block.component';
import { GoalsBlockComponent } from './blocks/goals-block.component';
import { MonthBlockComponent } from './blocks/month-block.component';
import { StartBlockComponent } from './blocks/start-block.component';
import { PatrimonyBlockComponent } from './blocks/patrimony-block.component';
import { DashboardStore } from './dashboard.store';

/**
 * Primeira tela depois do login, e a única que cruza módulos.
 *
 * A ordem dos blocos é a tese da tela: patrimônio em destaque (uma resposta,
 * não um painel), depois o mês corrente — a outra pergunta de todo dia —,
 * depois o que pede ação, e por último o acompanhamento das metas.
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
    PatrimonyBlockComponent,
    MonthBlockComponent,
    StartBlockComponent,
    AttentionBlockComponent,
    GoalsBlockComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
  protected readonly state = inject(AuthState);
  protected readonly store = inject(DashboardStore);

  constructor() {
    // Chamadas em paralelo, cada uma dona do seu bloco. O texto da IA não
    // entra: ele só sai quando a pessoa pede, no próprio bloco.
    this.store.loadAll();
  }
}
