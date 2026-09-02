import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { MonthlyTaxReport } from '../../../core/models/tax.models';
import { CustodiansService } from '../../../core/services/custodians.service';
import { fullDate } from '../../../shared/format/month';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { TaxService } from '../services/tax.service';
import { hasValue } from '../utils/tax-notes';
import { AssessmentBlockComponent } from './assessment-block.component';
import { CardComponent } from '../../../shared/components/card.component';
import { IconTileComponent } from '../../../shared/components/icon-tile.component';
import { BadgeDirective } from '../../../shared/directives/badge.directive';
import { DataTableDirective } from '../../../shared/directives/data-table.directive';
import { TermComponent } from '../../../shared/components/term.component';

@Component({
  selector: 'app-monthly-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TermComponent,
    RouterLink,
    MoneyPipe,
    AssessmentBlockComponent,
    CardComponent,
    BadgeDirective,
    DataTableDirective,
    IconTileComponent,
  ],
  templateUrl: './monthly-report.component.html',
  styleUrl: './monthly-report.component.scss',
})
export class MonthlyReportComponent {
  private readonly service = inject(TaxService);
  private readonly custodians = inject(CustodiansService);

  /**
   * Mês apurado, `YYYY-MM`. Vem por input, e não da URL: quem lê a URL é a
   * tela do Fiscal, dona do seletor — aqui só se apura e se mostra.
   */
  readonly month = input.required<string>();

  protected readonly report = signal<MonthlyTaxReport | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');

  protected readonly due = computed(() => hasValue(this.report()?.totalTaxDueViaDarf));
  /**
   * O PREJUÍZO A COMPENSAR, POR EIXO — e a soma é RECUSADA.
   *
   * O protótipo desenha um card só, com um número só. Mas
   * `lossCarriedToNextMonth` é campo de `TaxAssessment`, ou seja **por
   * apuração**: swing, day trade e cripto têm cada um o seu, e eles NÃO se
   * compensam entre si — é exatamente por isso que a apuração os mantém
   * separados. `MonthlyTaxReport` não tem agregado dele, ao contrário de
   * `totalTaxDueViaDarf`, e essa ausência é contrato, não esquecimento.
   *
   * Somar os três daria um número que não existe em lugar nenhum e, pior,
   * prometeria uma capacidade de abatimento maior que a de qualquer bucket:
   * R$ 1.000 de prejuízo em swing não abate um centavo de lucro em cripto.
   * É a mesma armadilha dos quatro rótulos por mês, que também foram
   * recusados — o front decidindo justamente o que a apuração separa.
   *
   * Então é uma linha por eixo que TENHA prejuízo acumulado, e nenhum total.
   */
  protected readonly prejuizoAcumulado = computed(() => {
    const data = this.report();
    if (!data) return [];
    return [
      { eixo: 'Swing trade', valor: data.stocks.swing?.lossCarriedToNextMonth },
      { eixo: 'Day trade', valor: data.stocks.day?.lossCarriedToNextMonth },
      { eixo: 'Cripto', valor: data.crypto?.lossCarriedToNextMonth },
    ].filter((linha): linha is { eixo: string; valor: string } => hasValue(linha.valor));
  });

  protected readonly iof = computed(() => hasValue(this.report()?.totalIofWithheld));
  protected readonly date = fullDate;

  constructor() {
    this.custodians.ensureLoaded();
    effect(() => this.load(this.month()));
  }

  private load(month: string): void {
    const [year, position] = month.split('-').map(Number);
    this.loading.set(true);
    this.loadError.set('');
    this.service.monthly(year, position).subscribe({
      next: (report) => {
        this.report.set(report);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível apurar este mês.');
      },
    });
  }

  /** O resgate traz só o id; o nome vem do cadastro compartilhado. */
  protected custodian(id: number): string {
    return this.custodians.custodians().find((item) => item.id === id)?.name ?? '—';
  }

  /** Mês sem venda e sem resgate: as três seções vazias ao mesmo tempo. */
  protected empty(data: MonthlyTaxReport): boolean {
    return (
      data.stocks.swing === null &&
      data.stocks.day === null &&
      data.crypto === null &&
      data.fixedIncome.redemptions.length === 0
    );
  }
}
