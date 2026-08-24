import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AppUpdateService } from '../../core/services/app-update.service';
import { ButtonDirective } from '../directives/button.directive';

/**
 * Faixa de "tem versão nova".
 *
 * Fica na casca, uma vez só, e ACIMA da barra inferior no mobile — embaixo
 * dela o aviso ficaria atrás da navegação, que é fixa. `role="status"` em vez
 * de `alert`: é informação, não urgência, e não deve interromper quem está
 * preenchendo um formulário.
 */
@Component({
  selector: 'app-update-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonDirective],
  templateUrl: './update-banner.component.html',
  styleUrl: './update-banner.component.scss',
})
export class UpdateBannerComponent {
  protected readonly updates = inject(AppUpdateService);

  protected reload(): void {
    void this.updates.reload();
  }
}
