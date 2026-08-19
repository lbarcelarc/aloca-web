import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CompoundProjection } from '../../../core/models/projection.models';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import {
  ChartPoint,
  ChartSeries,
  SeriesChartComponent,
} from '../../../shared/components/series-chart.component';
import { decimalValidator, toApiDecimal } from '../../../shared/format/decimal-input';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { ProjectionService } from '../services/projection.service';

const HORIZONS = [
  { months: 12, label: '1 ano' },
  { months: 60, label: '5 anos' },
  { months: 120, label: '10 anos' },
  { months: 240, label: '20 anos' },
  { months: 360, label: '30 anos' },
];

const SERIES: ChartSeries[] = [
  { key: 'totalPatrimony', label: 'Patrimônio projetado', color: '#1d4ed8' },
  { key: 'contributedAccumulated', label: 'Só os aportes', color: '#6b7280', dashed: true },
];

@Component({
  selector: 'app-compound',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MoneyPipe, FieldErrorsComponent, SeriesChartComponent],
  template: `
    <header class="page-header"><h1>Projeção por juros compostos</h1></header>

    <form class="card" [formGroup]="form" (ngSubmit)="run()">
      <div class="field">
        <label for="contribution">Aporte mensal</label>
        <input id="contribution" type="text" inputmode="decimal" formControlName="contribution" />
        @if (form.controls.contribution.touched && form.controls.contribution.errors) {
          <app-field-errors [messages]="['Informe um valor, como 500 ou 1.000,00.']" />
        }
      </div>

      <div class="field">
        <label for="rate">Retorno anual que <strong>você</strong> espera (%)</label>
        <input id="rate" type="text" inputmode="decimal" formControlName="rate" />
        <!-- A API não busca histórico nem calcula retorno: o número é do
             usuário, e a tela precisa deixar isso explícito. -->
        <span class="hint">
          O sistema não estima essa taxa nem consulta histórico — o número é seu, e a projeção
          inteira depende dele.
        </span>
        @if (form.controls.rate.touched && form.controls.rate.errors) {
          <app-field-errors [messages]="['Informe um percentual, como 8 ou 10,5.']" />
        }
      </div>

      <div class="field">
        <label for="months">Prazo</label>
        <select id="months" formControlName="months">
          @for (option of horizons; track option.months) {
            <option [value]="option.months">{{ option.label }}</option>
          }
        </select>
      </div>

      <button type="submit" class="btn" [disabled]="running()">
        {{ running() ? 'Calculando…' : 'Projetar' }}
      </button>
    </form>

    @if (error()) {
      <p class="form-error" role="alert">{{ error() }}</p>
    }

    @if (result(); as data) {
      <div class="panel">
        <div class="chart">
          <h2>
            Patrimônio projetado em {{ horizonLabel(data.months) }}
            <span class="badge">simulação</span>
          </h2>
          <app-series-chart
            [points]="points()"
            [series]="chartSeries"
            [xLabel]="horizonLabel(data.months)"
            ariaLabel="Evolução do patrimônio projetado mês a mês, comparada ao total aportado"
          />
          <ul class="legend">
            @for (item of chartSeries; track item.key) {
              <li>
                <span
                  class="swatch"
                  [style.background]="item.color"
                  [class.dashed]="item.dashed"
                ></span>
                {{ item.label }}
              </li>
            }
          </ul>
        </div>

        <aside class="assumptions">
          <h3>Premissas que você informou</h3>
          <dl>
            <div>
              <dt>Patrimônio de hoje</dt>
              <dd>{{ data.initialPatrimony | money }}</dd>
            </div>
            <div>
              <dt>Aporte mensal</dt>
              <dd>{{ data.monthlyContribution | money }}</dd>
            </div>
            <div>
              <dt>Retorno anual</dt>
              <dd>{{ data.annualReturnRate }}%</dd>
            </div>
            <div>
              <dt>Equivalente mensal</dt>
              <dd>{{ data.effectiveMonthlyRate }}</dd>
            </div>
          </dl>
          <p class="note">
            O retorno é constante em todos os meses, sem oscilação. Nenhum mercado se comporta assim
            — para ver a faixa de resultados possíveis, use o Monte Carlo.
          </p>
        </aside>
      </div>

      <div class="totals">
        <div>
          <span class="label">Patrimônio ao fim</span>
          <strong>{{ data.finalTotalPatrimony | money }}</strong>
        </div>
        <div>
          <span class="label">Do seu bolso</span>
          <strong class="muted">{{ data.finalContributedAccumulated | money }}</strong>
        </div>
        <div>
          <span class="label">Rendimento acumulado</span>
          <strong class="muted">{{ data.finalYieldAccumulated | money }}</strong>
        </div>
      </div>

      <h3 class="section">Alguns marcos</h3>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Mês</th>
              <th class="numeric">Patrimônio</th>
              <th class="numeric">Aportado</th>
              <th class="numeric">Rendimento</th>
            </tr>
          </thead>
          <tbody>
            <!-- Marcos vêm de pontos REAIS da série, nunca interpolados. -->
            @for (point of milestones(); track point.month) {
              <tr>
                <td>{{ point.month }}</td>
                <td class="numeric">{{ point.totalPatrimony | money }}</td>
                <td class="numeric">{{ point.contributedAccumulated | money }}</td>
                <td class="numeric">{{ point.yieldAccumulated | money }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: `
    .card {
      display: flex;
      align-items: flex-end;
      gap: 1rem;
      flex-wrap: wrap;
      max-width: 48rem;
      padding: 1.25rem;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      background: #fff;
    }
    .card .field {
      flex: 1 1 12rem;
      margin-bottom: 0;
    }
    .panel {
      display: flex;
      gap: 1rem;
      flex-wrap: wrap;
      margin-top: 1.5rem;
    }
    .chart {
      flex: 3 1 24rem;
      padding: 1rem 1.25rem;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      background: #fff;
    }
    .chart h2 {
      margin: 0 0 0.75rem;
      font-size: 1rem;
    }
    .assumptions {
      flex: 1 1 16rem;
      padding: 1rem 1.25rem;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      background: #f9fafb;
    }
    .assumptions h3 {
      margin: 0 0 0.5rem;
      font-size: 0.9375rem;
    }
    .assumptions dl {
      margin: 0;
    }
    .assumptions dl > div {
      display: flex;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.25rem 0;
      font-size: 0.875rem;
    }
    .assumptions dt {
      color: #4b5563;
    }
    .assumptions dd {
      margin: 0;
      font-variant-numeric: tabular-nums;
    }
    .assumptions .note {
      margin: 0.75rem 0 0;
      font-size: 0.8125rem;
      line-height: 1.45;
      color: #4b5563;
    }
    ul.legend {
      display: flex;
      gap: 1rem;
      flex-wrap: wrap;
      margin: 0.5rem 0 0;
      padding: 0;
      list-style: none;
      font-size: 0.8125rem;
      color: #4b5563;
    }
    ul.legend li {
      display: flex;
      align-items: center;
      gap: 0.35rem;
    }
    .swatch {
      display: inline-block;
      width: 1rem;
      height: 0.2rem;
      border-radius: 2px;
    }
    .swatch.dashed {
      opacity: 0.6;
    }
    .totals {
      display: flex;
      gap: 1rem;
      flex-wrap: wrap;
      margin-top: 1rem;
    }
    .totals > div {
      flex: 1 1 12rem;
      padding: 0.85rem 1.1rem;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      background: #fff;
    }
    .totals .label {
      display: block;
      color: #6b7280;
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .totals strong {
      font-size: 1.25rem;
      font-variant-numeric: tabular-nums;
    }
    h3.section {
      margin: 1.75rem 0 0.75rem;
      font-size: 1rem;
    }
  `,
})
export class CompoundComponent {
  private readonly service = inject(ProjectionService);
  private readonly builder = inject(FormBuilder);

  protected readonly horizons = HORIZONS;
  protected readonly chartSeries = SERIES;

  protected readonly form = this.builder.nonNullable.group({
    contribution: ['500', [Validators.required, decimalValidator]],
    rate: ['8', [Validators.required, decimalValidator]],
    months: [120],
  });

  protected readonly result = signal<CompoundProjection | null>(null);
  protected readonly running = signal(false);
  protected readonly error = signal('');

  protected readonly points = computed<ChartPoint[]>(() =>
    (this.result()?.series ?? []).map((point) => ({
      x: point.month,
      values: {
        totalPatrimony: point.totalPatrimony,
        contributedAccumulated: point.contributedAccumulated,
      },
    })),
  );

  /** Um ponto por ano (ou o último mês), sempre da série que a API devolveu. */
  protected readonly milestones = computed(() => {
    const series = this.result()?.series ?? [];
    const step = series.length > 24 ? 12 : 3;
    const chosen = series.filter((point) => point.month % step === 0);
    const last = series[series.length - 1];
    if (last && chosen.at(-1)?.month !== last.month) chosen.push(last);
    return chosen;
  });

  protected horizonLabel(months: number): string {
    return HORIZONS.find((option) => option.months === months)?.label ?? `${months} meses`;
  }

  protected run(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.running()) return;

    const value = this.form.getRawValue();
    this.running.set(true);
    this.error.set('');
    this.service
      .compound(toApiDecimal(value.contribution), toApiDecimal(value.rate), Number(value.months))
      .subscribe({
        next: (projection) => {
          this.result.set(projection);
          this.running.set(false);
        },
        error: (error: unknown) => {
          this.running.set(false);
          this.result.set(null);
          this.error.set(describe(error));
        },
      });
  }
}

function describe(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) return 'Não foi possível projetar.';
  if (error.status === 0) return 'Não foi possível falar com a API. Verifique sua conexão.';
  const raw = (error.error as { message?: unknown } | null)?.message;
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) return raw.filter((m): m is string => typeof m === 'string').join(' ');
  return 'Não foi possível projetar.';
}
