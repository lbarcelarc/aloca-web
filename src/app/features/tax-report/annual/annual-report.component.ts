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
import { hasValue, isLoss } from '../utils/tax-notes';

/** Uma linha do resumo anual por classe fiscal. */
interface ClassRow {
  label: string;
  summary: AnnualClassSummary;
}

@Component({
  selector: 'app-annual-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MoneyPipe],
  template: `
    <header class="page-header">
      <div class="year-nav">
        <button type="button" class="btn secondary" aria-label="Ano anterior" (click)="step(-1)">
          ‹
        </button>
        <h1>{{ year() }}</h1>
        <button type="button" class="btn secondary" aria-label="Próximo ano" (click)="step(1)">
          ›
        </button>
      </div>
      <button type="button" class="btn" [disabled]="downloading()" (click)="exportCsv()">
        {{ downloading() ? 'Gerando…' : 'Exportar CSV' }}
      </button>
    </header>

    @if (downloadError()) {
      <p class="form-error" role="alert">{{ downloadError() }}</p>
    }

    @if (loading()) {
      <p class="muted">Apurando o ano…</p>
    } @else if (loadError()) {
      <p class="form-error" role="alert">{{ loadError() }}</p>
    } @else if (report(); as data) {
      <div class="tiles">
        <div class="tile due" [class.zero]="!due()">
          <span class="tile-label">A pagar no ano, via DARF</span>
          <strong>{{ data.totalTaxDueViaDarf | money }}</strong>
          <span class="tile-note">Soma do imposto apurado em ações e cripto nos 12 meses.</span>
          <span class="tile-note faint">
            O sistema não registra pagamentos: este total não diminui conforme você paga os DARFs de
            cada mês.
          </span>
        </div>

        <div class="tile withheld">
          <span class="tile-label">Retido na fonte no ano</span>
          <strong>{{ data.totalIrWithheldAtSource | money }}</strong>
          <span class="tile-note">
            Já descontado nos resgates de renda fixa — informativo para a declaração, não é valor a
            pagar.
          </span>
        </div>
      </div>

      <h2 class="section">Por classe</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Classe</th>
              <th class="numeric">Vendido</th>
              <th class="numeric">Resultado</th>
              <th class="numeric">Imposto devido</th>
              <th class="numeric">Prejuízo a compensar</th>
            </tr>
          </thead>
          <tbody>
            <!-- Uma linha por classe/modalidade, nunca uma linha "total": swing,
                 day trade e cripto não se compensam entre si. -->
            @for (row of classRows(); track row.label) {
              <tr>
                <td>{{ row.label }}</td>
                <td class="numeric">{{ row.summary.totalSold | money }}</td>
                <td class="numeric" [class.negative]="negative(row.summary.totalGrossResult)">
                  {{ row.summary.totalGrossResult | money }}
                </td>
                <td class="numeric">{{ row.summary.totalTaxDue | money }}</td>
                <td class="numeric">{{ row.summary.lossCarriedRemainingEndOfYear | money }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <p class="note muted">
        O prejuízo a compensar atravessa a virada do ano: ele segue abatendo lucros futuros da mesma
        modalidade, sem prazo para vencer.
      </p>

      <h2 class="section">Renda fixa</h2>
      @if (data.fixedIncome.redemptionCount === 0) {
        <p class="muted">Nenhum resgate no ano.</p>
      } @else {
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th class="numeric">Resgates</th>
                <th class="numeric">Principal resgatado</th>
                <th class="numeric">Rendimento</th>
                <th class="numeric">IR retido</th>
                <th class="numeric">IOF retido</th>
                <th class="numeric">Recebido</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td class="numeric">{{ data.fixedIncome.redemptionCount }}</td>
                <td class="numeric">{{ data.fixedIncome.totalPrincipalRedeemed | money }}</td>
                <td class="numeric">{{ data.fixedIncome.totalGrossYield | money }}</td>
                <td class="numeric">{{ data.fixedIncome.totalIrWithheld | money }}</td>
                <td class="numeric">{{ data.fixedIncome.totalIofWithheld | money }}</td>
                <td class="numeric strong">{{ data.fixedIncome.totalNetReceived | money }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="note muted">
          O IOF não é imposto de renda e está fora dos totais de IR desta tela.
        </p>
      }

      <h2 class="section">Mês a mês</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Mês</th>
              <th class="numeric">Vendido</th>
              <th class="numeric">A pagar (DARF)</th>
              <th class="numeric">Retido na fonte</th>
              <th>Vencimento</th>
            </tr>
          </thead>
          <tbody>
            <!-- Meses sem movimento ficam esmaecidos em vez de sumir: eles
                 foram apurados, e a ausência é informação. -->
            @for (month of data.months; track month.month) {
              <tr [class.empty]="!moved(month)">
                <td>
                  <a [routerLink]="['/tax-report']" [queryParams]="{ month: monthParam(month) }">{{
                    shortMonth(month)
                  }}</a>
                </td>
                <td class="numeric">{{ soldIn(month) }}</td>
                <td class="numeric">{{ month.totalTaxDueViaDarf | money }}</td>
                <td class="numeric">{{ month.totalIrWithheldAtSource | money }}</td>
                <td>{{ moved(month) ? date(month.darfDueDate) : '—' }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: `
    .year-nav {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .year-nav h1 {
      min-width: 5rem;
      margin: 0;
      text-align: center;
      font-size: 1.375rem;
    }
    .year-nav .btn {
      padding: 0.35rem 0.7rem;
      font-size: 1rem;
    }
    .tiles {
      display: flex;
      gap: 1rem;
      flex-wrap: wrap;
    }
    .tile {
      flex: 1 1 18rem;
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      padding: 1rem 1.25rem;
      border-radius: 12px;
      border: 1px solid #e5e7eb;
      background: #fff;
    }
    .tile.due {
      border-color: #1d4ed8;
      background: #f8faff;
    }
    .tile.due.zero {
      border-color: #e5e7eb;
      background: #fff;
    }
    .tile-label {
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #6b7280;
    }
    .tile.due .tile-label {
      color: #1d4ed8;
      font-weight: 700;
    }
    .tile strong {
      font-size: 1.75rem;
      font-variant-numeric: tabular-nums;
    }
    .tile.withheld strong {
      font-size: 1.25rem;
      color: #4b5563;
    }
    .tile-note {
      color: #4b5563;
      font-size: 0.8125rem;
      line-height: 1.4;
    }
    .tile-note.faint {
      color: #6b7280;
      font-size: 0.75rem;
    }
    h2.section {
      margin: 1.75rem 0 0.75rem;
      font-size: 1.0625rem;
    }
    td.negative {
      color: #b3261e;
    }
    td.strong {
      font-weight: 600;
    }
    tr.empty td {
      color: #9ca3af;
    }
    .note {
      margin: 0.75rem 0 0;
      max-width: 52rem;
      font-size: 0.8125rem;
      line-height: 1.5;
    }
  `,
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
  protected readonly negative = isLoss;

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
