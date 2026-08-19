import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';

/**
 * Casca da projeção. O aviso de que isto é simulação, e não previsão, fica
 * aqui: um gráfico subindo por 30 anos convida a ser lido como promessa, e o
 * lugar de desfazer isso é antes do gráfico, não depois.
 */
@Component({
  selector: 'app-projection-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ColdStartNoticeComponent],
  templateUrl: './projection-layout.component.html',
  styleUrl: './projection-layout.component.scss',
})
export class ProjectionLayoutComponent {}
