import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RequestStatusService } from '../../core/services/request-status.service';

/**
 * Aviso exibido quando alguma requisição passa de 5 segundos — quase sempre o
 * cold start da API no free tier do Render.
 */
@Component({
  selector: 'app-cold-start-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cold-start-notice.component.html',
  styleUrl: './cold-start-notice.component.scss',
})
export class ColdStartNoticeComponent {
  protected readonly status = inject(RequestStatusService);
}
