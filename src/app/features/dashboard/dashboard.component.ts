import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AuthState } from '../../state/auth.state';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';
import { AttentionBlockComponent } from './blocks/attention-block.component';
import { GoalsBlockComponent } from './blocks/goals-block.component';
import { InsightBlockComponent } from './blocks/insight-block.component';
import { PatrimonyBlockComponent } from './blocks/patrimony-block.component';
import { DashboardStore } from './dashboard.store';

/**
 * Primeira tela depois do login, e a única que cruza módulos.
 *
 * A ordem dos blocos é a tese da tela: patrimônio em destaque (uma resposta,
 * não um painel), depois o que pede ação, depois o acompanhamento das metas,
 * e por último a leitura interpretativa — que é comentário do que já está
 * acima, não informação nova.
 *
 * Ficou de fora, de propósito: saldo do mês (a API não agrega receitas e
 * despesas, e somar aqui seria cálculo financeiro no front — ver a pendência
 * no CLAUDE.md), gráficos de projeção, lista de posições e últimas
 * transações. Tudo isso está a um clique, e aqui só competiria pela atenção.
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
    AttentionBlockComponent,
    GoalsBlockComponent,
    InsightBlockComponent,
  ],
  template: `
    <section class="dashboard">
      <header class="page-header">
        <h1>Olá, {{ state.displayName() || 'bem-vindo' }}</h1>
      </header>

      <app-cold-start-notice />

      <div class="stack">
        <app-patrimony-block />
        <div class="row">
          <app-attention-block />
          <app-goals-block />
        </div>
        <app-insight-block />
      </div>
    </section>
  `,
  styles: `
    .dashboard {
      padding: 1.5rem 2rem 3rem;
    }
    .page-header h1 {
      font-size: 1.375rem;
    }
    .stack {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .row {
      display: flex;
      gap: 1rem;
      flex-wrap: wrap;
    }
    .row > * {
      flex: 1 1 22rem;
    }
  `,
})
export class DashboardComponent {
  protected readonly state = inject(AuthState);
  private readonly store = inject(DashboardStore);

  constructor() {
    // Quatro chamadas em paralelo, cada uma dona do seu bloco.
    this.store.loadAll();
  }
}
