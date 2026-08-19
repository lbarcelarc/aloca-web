import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';
import { safeMonth } from '../../shared/format/month';

/**
 * Casca da feature: telas irmãs de transações, orçamento e categorias, como no
 * portfolio — cada uma linkável, sobrevive a F5 e vira um chunk próprio.
 *
 * A diferença é o mês: transações e orçamento são duas visões do **mesmo** mês,
 * então ele é estado da feature e não da tela. Fica em `?month=YYYY-MM` (a
 * query string é global na rota) e os links da sub-navegação o carregam, de
 * modo que trocar de aba não perde o mês em que o usuário estava. Categorias
 * não usa o mês, mas também o preserva para a volta.
 */
@Component({
  selector: 'app-cash-flow-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ColdStartNoticeComponent],
  templateUrl: './cash-flow-layout.component.html',
  styleUrl: './cash-flow-layout.component.scss',
})
export class CashFlowLayoutComponent {
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap);
  protected readonly month = computed(() => safeMonth(this.params()?.get('month')));
}
