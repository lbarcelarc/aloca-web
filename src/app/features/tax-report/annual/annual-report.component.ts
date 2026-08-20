import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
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
import { ButtonDirective } from '../../../shared/directives/button.directive';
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
    ButtonDirective,
    DataTableDirective,
    SignedValueComponent,
  ],
  templateUrl: './annual-report.component.html',
  styleUrl: './annual-report.component.scss',
})
export class AnnualReportComponent {
  private readonly service = inject(TaxService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly params = toSignal(this.route.queryParamMap);
  protected readonly year = computed(() => safeYear(this.params()?.get('year')));

  protected readonly report = signal<AnnualTaxReport | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly downloading = signal(false);
  protected readonly downloadError = signal('');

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

  protected step(delta: number): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { year: this.year() + delta },
      queryParamsHandling: 'merge',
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

  protected exportCsv(): void {
    if (this.downloading()) return;
    this.downloading.set(true);
    this.downloadError.set('');
    this.service.annualCsv(this.year()).subscribe({
      next: ({ blob, filename }) => {
        this.downloading.set(false);
        saveBlob(blob, filename);
      },
      error: () => {
        this.downloading.set(false);
        this.downloadError.set('Não foi possível gerar o CSV.');
      },
    });
  }
}

/** Ano válido da URL, ou o corrente. */
function safeYear(value: string | null | undefined): number {
  const year = Number(value);
  if (Number.isInteger(year) && year >= 2000 && year <= 2999) return year;
  return new Date().getFullYear();
}

/** Entrega o arquivo ao navegador a partir do blob autenticado. */
function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
