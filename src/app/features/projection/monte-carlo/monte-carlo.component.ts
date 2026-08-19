import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MonteCarloProjection } from '../../../core/models/projection.models';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import {
  ChartBand,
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

/**
 * Os nomes existem para impedir três leituras erradas: p50 não é "o resultado
 * provável", p90 não é meta, e p10 não é piso garantido.
 */
const SCENARIOS: ReadonlyArray<{
  key: 'p10' | 'p50' | 'p90';
  title: string;
  meaning: string;
  color: string;
}> = [
  {
    key: 'p90',
    title: 'Cenário otimista',
    meaning: 'Só 10% das trajetórias simuladas superaram este valor. Não é meta.',
    color: '#047857',
  },
  {
    key: 'p50',
    title: 'Mediana das trajetórias',
    meaning:
      'Metade das trajetórias terminou acima, metade abaixo. Não é "o resultado provável" — é o meio da distribuição.',
    color: '#1d4ed8',
  },
  {
    key: 'p10',
    title: 'Cenário pessimista',
    meaning:
      'Só 10% das trajetórias terminaram abaixo disto. Não é um piso garantido: pode ser pior.',
    color: '#b45309',
  },
];

const CHART_SERIES: ChartSeries[] = [
  { key: 'p90', label: 'Otimista (p90)', color: '#047857', dashed: true },
  { key: 'p50', label: 'Mediana (p50)', color: '#1d4ed8' },
  { key: 'p10', label: 'Pessimista (p10)', color: '#b45309', dashed: true },
];

const BAND: ChartBand = { upperKey: 'p90', lowerKey: 'p10', color: '#1d4ed8' };

@Component({
  selector: 'app-monte-carlo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MoneyPipe, FieldErrorsComponent, SeriesChartComponent],
  template: `
    <header class="page-header"><h1>Monte Carlo</h1></header>

    <form class="card" [formGroup]="form" (ngSubmit)="run()">
      <div class="field">
        <label for="mc-contribution">Aporte mensal</label>
        <input
          id="mc-contribution"
          type="text"
          inputmode="decimal"
          formControlName="contribution"
        />
        @if (form.controls.contribution.touched && form.controls.contribution.errors) {
          <app-field-errors [messages]="['Informe um valor, como 500 ou 1.000,00.']" />
        }
      </div>

      <div class="field">
        <label for="mc-rate">Retorno anual que <strong>você</strong> espera (%)</label>
        <input id="mc-rate" type="text" inputmode="decimal" formControlName="rate" />
        @if (form.controls.rate.touched && form.controls.rate.errors) {
          <app-field-errors [messages]="['Informe um percentual, como 8 ou 10,5.']" />
        }
      </div>

      <div class="field">
        <label for="mc-vol">Volatilidade anual que <strong>você</strong> assume (%)</label>
        <input id="mc-vol" type="text" inputmode="decimal" formControlName="volatility" />
        @if (form.controls.volatility.touched && form.controls.volatility.errors) {
          <app-field-errors [messages]="['Informe um percentual, como 15 ou 20.']" />
        }
      </div>

      <div class="field">
        <label for="mc-months">Prazo</label>
        <select id="mc-months" formControlName="months">
          @for (option of horizons; track option.months) {
            <option [value]="option.months">{{ option.label }}</option>
          }
        </select>
      </div>

      <div class="field">
        <label for="mc-scenarios">Cenários</label>
        <select id="mc-scenarios" formControlName="scenarios">
          @for (option of scenarioCounts; track option) {
            <option [value]="option">{{ option }}</option>
          }
        </select>
      </div>

      <button type="submit" class="btn" [disabled]="running()">
        {{ running() ? 'Sorteando…' : 'Simular' }}
      </button>

      <!-- Os dois números que mais parecem "análise do sistema" são os dois
           que o sistema não calcula. -->
      <p class="inputs-note">
        Retorno e volatilidade são <strong>informados por você</strong>. A API não consulta
        histórico nem mede a volatilidade da sua carteira — ela sorteia trajetórias a partir dos
        números que você digitou aqui.
      </p>
    </form>

    @if (error()) {
      <p class="form-error" role="alert">{{ error() }}</p>
    }

    @if (result(); as data) {
      <div class="panel">
        <div class="chart">
          <h2>
            Faixa de resultados em {{ horizonLabel(data.months) }}
            <span class="badge">simulação</span>
          </h2>
          <app-series-chart
            [points]="points()"
            [series]="chartSeries"
            [band]="band"
            [xLabel]="horizonLabel(data.months)"
            ariaLabel="Funil de cenários: percentis 10, 50 e 90 do patrimônio simulado, mês a mês"
          />
          <ul class="legend">
            @for (item of chartSeries; track item.key) {
              <li>
                <span class="swatch" [style.background]="item.color"></span>
                {{ item.label }}
              </li>
            }
          </ul>
        </div>

        <!-- Premissas no mesmo cartão do gráfico, não em rodapé nem tooltip:
             o número sozinho não significa nada sem elas. -->
        <aside class="assumptions">
          <h3>Premissas que você informou</h3>
          <dl>
            <div>
              <dt>Retorno esperado</dt>
              <dd>{{ data.expectedReturnRate }}% a.a.</dd>
            </div>
            <div>
              <dt>Volatilidade</dt>
              <dd>{{ data.volatility }}% a.a.</dd>
            </div>
            <div>
              <dt>Aporte mensal</dt>
              <dd>{{ data.monthlyContribution | money }}</dd>
            </div>
            <div>
              <dt>Patrimônio de hoje</dt>
              <dd>{{ data.initialPatrimony | money }}</dd>
            </div>
          </dl>

          <h3>Como o cálculo foi feito</h3>
          <dl>
            <div>
              <dt>Distribuição</dt>
              <dd>{{ data.assumptions.distribution }}</dd>
            </div>
            <div>
              <dt>Retorno mensal médio (log)</dt>
              <dd>{{ data.assumptions.monthlyMeanLogReturn }}</dd>
            </div>
            <div>
              <dt>Volatilidade mensal</dt>
              <dd>{{ data.assumptions.monthlyVolatility }}</dd>
            </div>
            <div>
              <dt>Trajetórias sorteadas</dt>
              <dd>{{ data.assumptions.scenarios }}</dd>
            </div>
          </dl>

          <!-- A seed identifica ESTE sorteio; não é configuração do usuário. -->
          <p class="seed">
            <span class="seed-label">Identificação deste sorteio</span>
            <code>{{ data.assumptions.seed }}</code>
            <span class="seed-note">
              Este número não é uma configuração sua e não pode ser reaproveitado: ele apenas
              carimba a rodada que produziu o gráfico acima. Simular de novo com exatamente os
              mesmos valores sorteia outras trajetórias e chega a números um pouco diferentes — isso
              é do método, não um erro.
            </span>
          </p>

          <p class="api-note">{{ data.assumptions.note }}</p>
        </aside>
      </div>

      <h3 class="section">Onde cada cenário termina</h3>
      <ul class="scenarios">
        @for (scenario of scenarios; track scenario.key) {
          <li>
            <header>
              <span class="dot" [style.background]="scenario.color"></span>
              <span class="title">{{ scenario.title }}</span>
              <strong>{{ finalOf(data, scenario.key) | money }}</strong>
            </header>
            <p>{{ scenario.meaning }}</p>
          </li>
        }
      </ul>
    }
  `,
  styles: `
    .card {
      display: flex;
      align-items: flex-end;
      gap: 1rem;
      flex-wrap: wrap;
      max-width: 60rem;
      padding: 1.25rem;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      background: #fff;
    }
    .card .field {
      flex: 1 1 11rem;
      margin-bottom: 0;
    }
    .inputs-note {
      flex: 1 1 100%;
      margin: 0.25rem 0 0;
      color: #4b5563;
      font-size: 0.8125rem;
      line-height: 1.45;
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
      flex: 1 1 18rem;
      padding: 1rem 1.25rem;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      background: #f9fafb;
    }
    .assumptions h3 {
      margin: 0 0 0.5rem;
      font-size: 0.9375rem;
    }
    .assumptions h3 + dl {
      margin-bottom: 1rem;
    }
    .assumptions dl {
      margin: 0;
    }
    .assumptions dl > div {
      display: flex;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.2rem 0;
      font-size: 0.875rem;
    }
    .assumptions dt {
      color: #4b5563;
    }
    .assumptions dd {
      margin: 0;
      font-variant-numeric: tabular-nums;
    }
    .seed {
      margin: 0 0 0.75rem;
      padding: 0.6rem 0.75rem;
      border: 1px dashed #d1d5db;
      border-radius: 8px;
      background: #fff;
    }
    .seed-label {
      display: block;
      color: #6b7280;
      font-size: 0.6875rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .seed code {
      font-size: 0.9375rem;
    }
    .seed-note {
      display: block;
      margin-top: 0.35rem;
      color: #4b5563;
      font-size: 0.75rem;
      line-height: 1.45;
    }
    .api-note {
      margin: 0;
      color: #4b5563;
      font-size: 0.75rem;
      line-height: 1.5;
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
    h3.section {
      margin: 1.75rem 0 0.75rem;
      font-size: 1rem;
    }
    ul.scenarios {
      display: grid;
      gap: 0.75rem;
      grid-template-columns: repeat(auto-fill, minmax(20rem, 1fr));
      margin: 0;
      padding: 0;
      list-style: none;
    }
    ul.scenarios li {
      padding: 0.9rem 1.1rem;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      background: #fff;
    }
    ul.scenarios header {
      display: flex;
      align-items: baseline;
      gap: 0.5rem;
      margin-bottom: 0.35rem;
    }
    ul.scenarios .title {
      flex: 1;
      font-weight: 600;
    }
    ul.scenarios strong {
      font-variant-numeric: tabular-nums;
    }
    ul.scenarios p {
      margin: 0;
      color: #4b5563;
      font-size: 0.8125rem;
      line-height: 1.45;
    }
    .dot {
      width: 0.6rem;
      height: 0.6rem;
      border-radius: 999px;
    }
  `,
})
export class MonteCarloComponent {
  private readonly service = inject(ProjectionService);
  private readonly builder = inject(FormBuilder);

  protected readonly horizons = HORIZONS;
  protected readonly scenarioCounts = [100, 500, 1000, 2000, 5000];
  protected readonly scenarios = SCENARIOS;
  protected readonly chartSeries = CHART_SERIES;
  protected readonly band = BAND;

  protected readonly form = this.builder.nonNullable.group({
    contribution: ['500', [Validators.required, decimalValidator]],
    rate: ['8', [Validators.required, decimalValidator]],
    volatility: ['15', [Validators.required, decimalValidator]],
    months: [120],
    scenarios: [1000],
  });

  protected readonly result = signal<MonteCarloProjection | null>(null);
  protected readonly running = signal(false);
  protected readonly error = signal('');

  protected readonly points = computed<ChartPoint[]>(() =>
    (this.result()?.series ?? []).map((point) => ({
      x: point.month,
      values: { p10: point.p10, p50: point.p50, p90: point.p90 },
    })),
  );

  protected finalOf(data: MonteCarloProjection, key: 'p10' | 'p50' | 'p90'): string {
    return data.final[key];
  }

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
      .monteCarlo(
        toApiDecimal(value.contribution),
        toApiDecimal(value.rate),
        toApiDecimal(value.volatility),
        Number(value.months),
        Number(value.scenarios),
      )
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
  if (!(error instanceof HttpErrorResponse)) return 'Não foi possível simular.';
  if (error.status === 0) return 'Não foi possível falar com a API. Verifique sua conexão.';
  const raw = (error.error as { message?: unknown } | null)?.message;
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) return raw.filter((m): m is string => typeof m === 'string').join(' ');
  return 'Não foi possível simular.';
}
