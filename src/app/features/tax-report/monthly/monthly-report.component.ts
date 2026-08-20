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
import { MonthlyTaxReport } from '../../../core/models/tax.models';
import { CustodiansService } from '../../../core/services/custodians.service';
import { fullDate, monthLabel, safeMonth, shiftMonth } from '../../../shared/format/month';
import { MonthPickerComponent } from '../../../shared/components/month-picker.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { TaxService } from '../services/tax.service';
import { hasValue } from '../utils/tax-notes';
import { AssessmentBlockComponent } from './assessment-block.component';
import { CardComponent } from '../../../shared/components/card.component';
import { BadgeDirective } from '../../../shared/directives/badge.directive';
import { DataTableDirective } from '../../../shared/directives/data-table.directive';
import { TermComponent } from '../../../shared/components/term.component';

@Component({
  selector: 'app-monthly-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TermComponent,
    MonthPickerComponent,
    RouterLink,
    MoneyPipe,
    AssessmentBlockComponent,
    CardComponent,
    BadgeDirective,
    DataTableDirective,
  ],
  templateUrl: './monthly-report.component.html',
  styleUrl: './monthly-report.component.scss',
})
export class MonthlyReportComponent {
  private readonly service = inject(TaxService);
  private readonly custodians = inject(CustodiansService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly params = toSignal(this.route.queryParamMap);
  protected readonly month = computed(() => safeMonth(this.params()?.get('month')));
  protected readonly label = computed(() => monthLabel(this.month()));

  protected readonly report = signal<MonthlyTaxReport | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');

  protected readonly due = computed(() => hasValue(this.report()?.totalTaxDueViaDarf));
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
  protected custodian(id: string): string {
    return this.custodians.custodians().find((item) => item.id === id)?.name ?? '—';
  }

  protected step(delta: number): void {
    this.goTo(shiftMonth(this.month(), delta));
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

  protected pick(month: string): void {
    this.goTo(month);
  }

  private goTo(month: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { month },
      queryParamsHandling: 'merge',
    });
  }
}
