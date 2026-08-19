import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';

/**
 * Casca da feature: sub-navegação fixa entre posições, operações e os dois
 * cadastros. São rotas irmãs, não abas em memória — cada tela é linkável,
 * sobrevive a F5 e vira um chunk próprio.
 */
@Component({
  selector: 'app-portfolio-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ColdStartNoticeComponent],
  templateUrl: './portfolio-layout.component.html',
  styleUrl: './portfolio-layout.component.scss',
})
export class PortfolioLayoutComponent {}
