import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';

/**
 * Casca da feature fiscal.
 *
 * O aviso de que isto é apoio, e não declaração, fica aqui: faixa fixa acima
 * de qualquer número, nas duas telas. Rodapé não serve — é justamente onde
 * ninguém lê, e este é o mal-entendido mais caro que a feature pode causar.
 */
@Component({
  selector: 'app-tax-report-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ColdStartNoticeComponent],
  templateUrl: './tax-report-layout.component.html',
  styleUrl: './tax-report-layout.component.scss',
})
export class TaxReportLayoutComponent {}
