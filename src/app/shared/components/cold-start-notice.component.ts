import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RequestStatusService } from '../../core/services/request-status.service';

/**
 * Aviso exibido quando alguma requisição passa de 5 segundos — quase sempre o
 * cold start da API no free tier do Render.
 */
@Component({
  selector: 'app-cold-start-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (status.isSlow()) {
      <p class="cold-start" role="status">
        A API hiberna quando fica ociosa e está acordando agora. A primeira chamada pode levar até
        um minuto — pode aguardar, não travou.
      </p>
    }
  `,
  styles: `
    .cold-start {
      margin: 0 0 1rem;
      padding: 0.75rem 1rem;
      border-radius: 8px;
      border: 1px solid #f0d48a;
      background: #fdf6e3;
      color: #6b5415;
      font-size: 0.875rem;
      line-height: 1.4;
    }
  `,
})
export class ColdStartNoticeComponent {
  protected readonly status = inject(RequestStatusService);
}
