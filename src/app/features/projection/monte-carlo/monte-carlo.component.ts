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
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { CardComponent } from '../../../shared/components/card.component';
import { BadgeDirective } from '../../../shared/directives/badge.directive';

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
    color: 'var(--positive)',
  },
  {
    key: 'p50',
    title: 'Mediana das trajetórias',
    meaning:
      'Metade das trajetórias terminou acima, metade abaixo. Não é "o resultado provável" — é o meio da distribuição.',
    color: 'var(--primary)',
  },
  {
    key: 'p10',
    title: 'Cenário pessimista',
    meaning:
      'Só 10% das trajetórias terminaram abaixo disto. Não é um piso garantido: pode ser pior.',
    color: 'var(--warning)',
  },
];

const CHART_SERIES: ChartSeries[] = [
  { key: 'p90', label: 'Otimista (p90)', color: 'var(--positive)', dashed: true },
  { key: 'p50', label: 'Mediana (p50)', color: 'var(--primary)' },
  { key: 'p10', label: 'Pessimista (p10)', color: 'var(--warning)', dashed: true },
];

const BAND: ChartBand = { upperKey: 'p90', lowerKey: 'p10', color: 'var(--primary)' };

@Component({
  selector: 'app-monte-carlo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MoneyPipe,
    FieldErrorsComponent,
    SeriesChartComponent,
    ButtonDirective,
    BadgeDirective,
    CardComponent,
  ],
  templateUrl: './monte-carlo.component.html',
  styleUrl: './monte-carlo.component.scss',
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
