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
import {
  AnnualClassSummary,
  AnnualTaxReport,
  MonthlyTaxReport,
} from '../../../core/models/tax.models';
import { formatMoney } from '../../../shared/format/decimal-format';
import { monthLabel } from '../../../shared/format/month';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { TaxService } from '../services/tax.service';
import { hasValue } from '../utils/tax-notes';
import { CardComponent } from '../../../shared/components/card.component';
import { DataTableDirective } from '../../../shared/directives/data-table.directive';
import { SignedValueComponent } from '../../../shared/components/signed-value.component';
import { TermComponent } from '../../../shared/components/term.component';

/** Uma linha do resumo anual por classe fiscal. */
interface ClassRow {
  label: string;
  summary: AnnualClassSummary;
}

@Component({
  selector: 'app-annual-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TermComponent,
    RouterLink,
    MoneyPipe,
    CardComponent,
    DataTableDirective,
    SignedValueComponent,
  ],
  templateUrl: './annual-report.component.html',
  styleUrl: './annual-report.component.scss',
})
export class AnnualReportComponent {
  private readonly service = inject(TaxService);

  /** Ano apurado. Vem por input: o seletor é da tela do Fiscal. */
  readonly year = input.required<number>();

  protected readonly report = signal<AnnualTaxReport | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');

  protected readonly due = computed(() => hasValue(this.report()?.totalTaxDueViaDarf));

  protected readonly classRows = computed<ClassRow[]>(() => {
    const data = this.report();
    if (!data) return [];
    return [
      { label: 'Ações e BDR — swing trade', summary: data.stocks.swing },
      { label: 'Ações e BDR — day trade', summary: data.stocks.day },
      { label: 'Cripto', summary: data.crypto },
    ];
  });

  constructor() {
    effect(() => this.load(this.year()));
  }

  private load(year: number): void {
    this.loading.set(true);
    this.loadError.set('');
    this.service.annual(year).subscribe({
      next: (report) => {
        this.report.set(report);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível apurar este ano.');
      },
    });
  }

  protected monthParam(month: MonthlyTaxReport): string {
    return month.referenceMonth.slice(0, 7);
  }

  protected shortMonth(month: MonthlyTaxReport): string {
    return monthLabel(this.monthParam(month));
  }

  /** Houve movimento fiscal no mês? Sem isso, a linha fica esmaecida. */
  protected moved(month: MonthlyTaxReport): boolean {
    return (
      month.stocks.swing !== null ||
      month.stocks.day !== null ||
      month.crypto !== null ||
      month.fixedIncome.redemptions.length > 0
    );
  }

  /**
   * O total vendido do mês não vem agregado na resposta e somá-lo aqui seria
   * derivar valor monetário — então a coluna mostra o vendido de cada
   * apuração, ou traço quando não houve venda.
   */
  protected soldIn(month: MonthlyTaxReport): string {
    const sold = [month.stocks.swing, month.stocks.day, month.crypto]
      .filter((item) => item !== null)
      .map((item) => item.totalSold);
    return sold.length === 0 ? '—' : sold.map((value) => formatMoney(value)).join(' + ');
  }

  protected date(value: string): string {
    const [year, month, day] = value.slice(0, 10).split('-');
    return `${day}/${month}/${year}`;
  }

}
