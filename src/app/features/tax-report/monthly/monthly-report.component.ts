import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { MonthlyTaxReport } from '../../../core/models/tax.models';
import { CustodiansService } from '../../../core/services/custodians.service';
import { fullDate, monthLabel, safeMonth, shiftMonth } from '../../../shared/format/month';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { TaxService } from '../services/tax.service';
import { hasValue } from '../utils/tax-notes';
import { AssessmentBlockComponent } from './assessment-block.component';

@Component({
  selector: 'app-monthly-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe, AssessmentBlockComponent],
  template: `
    <header class="page-header">
      <div class="month-nav">
        <button type="button" class="btn secondary" aria-label="Mês anterior" (click)="step(-1)">
          ‹
        </button>
        <h1>{{ label() }}</h1>
        <button type="button" class="btn secondary" aria-label="Próximo mês" (click)="step(1)">
          ›
        </button>
        <input type="month" [value]="month()" aria-label="Escolher mês" (change)="pick($event)" />
      </div>
    </header>

    @if (loading()) {
      <p class="muted">Apurando o mês…</p>
    } @else if (loadError()) {
      <p class="form-error" role="alert">{{ loadError() }}</p>
    } @else if (report(); as data) {
      <!-- As duas naturezas nunca somam: uma é dívida do usuário, a outra já
           foi descontada na fonte. Só a primeira tem peso visual. -->
      <div class="tiles">
        <div class="tile due" [class.zero]="!due()">
          <span class="tile-label">Você precisa pagar</span>
          <strong>{{ data.totalTaxDueViaDarf | money }}</strong>
          @if (due()) {
            <span class="tile-note">
              DARF de ações e cripto, até {{ date(data.darfDueDate) }}.
            </span>
          } @else {
            <span class="tile-note">Nada a pagar neste mês.</span>
          }
          <!-- Sem isto o usuário espera que a tile suma depois de pagar. -->
          <span class="tile-note faint">
            O sistema não registra pagamentos: este valor continua aparecendo mesmo depois de você
            pagar o DARF.
          </span>
        </div>

        <div class="tile withheld">
          <span class="tile-label">Já retido na fonte</span>
          <strong>{{ data.totalIrWithheldAtSource | money }}</strong>
          <span class="tile-note">
            Descontado automaticamente nos resgates de renda fixa — nada a pagar.
          </span>
        </div>
      </div>

      <h2 class="section">Ações e BDR</h2>
      @if (data.stocks.swing || data.stocks.day) {
        <div class="blocks">
          @if (data.stocks.swing; as swing) {
            <app-assessment-block title="Swing trade" [assessment]="swing" scope="ACOES" />
          }
          @if (data.stocks.day; as day) {
            <app-assessment-block title="Day trade" [assessment]="day" scope="ACOES" />
          }
        </div>
        @if (data.stocks.swing && data.stocks.day) {
          <p class="note muted">
            Swing trade e day trade são apurados separadamente e não se compensam: prejuízo de um
            não abate lucro do outro, e cada um tem sua própria alíquota.
          </p>
        }
      } @else {
        <p class="muted">Nenhuma venda de ações ou BDR neste mês.</p>
      }

      <h2 class="section">Cripto</h2>
      @if (data.crypto; as crypto) {
        <div class="blocks">
          <app-assessment-block title="Vendas do mês" [assessment]="crypto" scope="CRYPTO" />
        </div>
      } @else {
        <p class="muted">Nenhuma venda de cripto neste mês.</p>
      }

      <h2 class="section">Renda fixa</h2>
      @if (data.fixedIncome.redemptions.length === 0) {
        <p class="muted">Nenhum resgate neste mês.</p>
      } @else {
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Papel</th>
                <th>Custodiante</th>
                <th>Resgate</th>
                <th class="numeric">Rendimento</th>
                <th class="numeric">IR retido</th>
                <th class="numeric">IOF retido</th>
                <th class="numeric">Recebido</th>
              </tr>
            </thead>
            <tbody>
              @for (item of data.fixedIncome.redemptions; track item.applicationId) {
                <tr>
                  <td>
                    <span class="badge">{{ item.paperType }}</span>
                  </td>
                  <td>{{ custodian(item.custodianId) }}</td>
                  <td>{{ date(item.redemptionDate) }}</td>
                  <td class="numeric">{{ item.grossYield | money }}</td>
                  <td class="numeric">{{ item.irWithheld | money }}</td>
                  <td class="numeric">{{ item.iofWithheld | money }}</td>
                  <td class="numeric strong">{{ item.netRedemptionValue | money }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <p class="note muted">
          O IR destes resgates já foi retido pela instituição — não entra no DARF.
          @if (iof()) {
            O IOF retido ({{ data.totalIofWithheld | money }})
            <strong>não é imposto de renda</strong>: é cobrado no resgate antecipado e não entra em
            nenhum total de IR desta tela.
          }
        </p>
      }
    }
  `,
  styles: `
    .month-nav {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .month-nav h1 {
      min-width: 11rem;
      margin: 0;
      font-size: 1.375rem;
    }
    .month-nav .btn {
      padding: 0.35rem 0.7rem;
      font-size: 1rem;
    }
    .month-nav input {
      padding: 0.4rem 0.5rem;
      border: 1px solid #d1d5db;
      border-radius: 8px;
      font-family: inherit;
      font-size: 0.875rem;
    }
    .tiles {
      display: flex;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 0.5rem;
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
    .blocks {
      display: flex;
      gap: 1rem;
      flex-wrap: wrap;
    }
    .note {
      margin: 0.75rem 0 0;
      max-width: 52rem;
      font-size: 0.8125rem;
      line-height: 1.5;
    }
    td.strong {
      font-weight: 600;
    }
  `,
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

  protected pick(event: Event): void {
    this.goTo(safeMonth((event.target as HTMLInputElement).value));
  }

  private goTo(month: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { month },
      queryParamsHandling: 'merge',
    });
  }
}
