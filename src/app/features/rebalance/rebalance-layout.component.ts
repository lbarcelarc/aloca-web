import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';

/**
 * Casca do rebalanceamento. Simular é a entrada padrão porque é o uso
 * recorrente — metas se definem uma vez, aporte acontece todo mês.
 */
@Component({
  selector: 'app-rebalance-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ColdStartNoticeComponent],
  templateUrl: './rebalance-layout.component.html',
  styleUrl: './rebalance-layout.component.scss',
})
export class RebalanceLayoutComponent {}
