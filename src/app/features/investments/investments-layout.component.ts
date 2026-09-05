import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';
import { IconComponent } from '../../shared/components/icon.component';
import { ButtonDirective } from '../../shared/directives/button.directive';
import { CompoundComponent } from '../projection/compound/compound.component';
import { PatrimonySeriesComponent } from './blocks/patrimony-series.component';
import { PatrimonyTotalComponent } from './blocks/patrimony-total.component';

/**
 * Casca de Investimentos: "onde meu dinheiro está", num lugar só.
 *
 * As duas abas são renda variável e renda fixa. Por baixo continuam sendo dois
 * módulos com modelos diferentes — quantidade e preço médio de um lado, valor
 * aplicado e taxa contratada do outro —, e isso não muda: juntar os modelos
 * quebraria preço médio e apuração de IR. O que se unifica é a LEITURA.
 *
 * Operações não é uma terceira aba, e a ausência é decisão: é o ledger por trás
 * de uma posição, não um terceiro tipo de investimento. Entra por baixo, pelo
 * ticker e pelo atalho da aba Variável, e mantém a aba Variável marcada
 * enquanto está aberta — senão a origem sumiria do mapa.
 *
 * A projeção é BLOCO, e fica fora das abas de propósito: ela projeta o
 * patrimônio inteiro, variável mais renda fixa. Pendurada numa aba, diria que
 * é sobre metade do dinheiro. Some no ledger, que é drill-down: ali a pergunta
 * é o passado de um ativo, não o futuro do patrimônio.
 */
@Component({
  selector: 'app-investments-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    RouterLink,
    ColdStartNoticeComponent,
    ButtonDirective,
    IconComponent,
    CompoundComponent,
    PatrimonySeriesComponent,
    PatrimonyTotalComponent,
  ],
  templateUrl: './investments-layout.component.html',
  styleUrl: './investments-layout.component.scss',
})
export class InvestmentsLayoutComponent {
  private readonly router = inject(Router);

  /** URL corrente, para marcar a aba e decidir o que o ledger esconde. */
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  private readonly path = computed(() => this.url().split('?')[0]);

  protected readonly onLedger = computed(() => this.path().startsWith('/investimentos/operacoes'));
  protected readonly onFixedIncome = computed(() =>
    this.path().startsWith('/investimentos/renda-fixa'),
  );
  protected readonly onVariable = computed(() => !this.onFixedIncome());
}
