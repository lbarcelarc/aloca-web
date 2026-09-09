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
import { DecimalPipe } from '../../../shared/pipes/decimal.pipe';
import { ProjectionService } from '../services/projection.service';
import { CardComponent } from '../../../shared/components/card.component';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { BadgeDirective } from '../../../shared/directives/badge.directive';
import { DataTableDirective } from '../../../shared/directives/data-table.directive';
import { TermComponent } from '../../../shared/components/term.component';
import { DecimalMaskDirective } from '../../../shared/directives/decimal-mask.directive';
import { ControlA11yDirective } from '../../../shared/a11y/control-a11y.directive';
import { FormA11yDirective } from '../../../shared/a11y/form-a11y.directive';

const HORIZONS = [
  { months: 12, label: '1 ano' },
  { months: 60, label: '5 anos' },
  { months: 120, label: '10 anos' },
  { months: 240, label: '20 anos' },
  { months: 360, label: '30 anos' },
];

const SERIES: ChartSeries[] = [
  { key: 'totalPatrimony', label: 'Patrimônio projetado', color: 'var(--primary)' },
  {
    key: 'contributedAccumulated',
    label: 'Só os aportes',
    color: 'var(--text-muted)',
    dashed: true,
  },
];

@Component({
  selector: 'app-compound',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    ControlA11yDirective,
    FormA11yDirective,
    DecimalMaskDirective,
    TermComponent,
    ReactiveFormsModule,
    MoneyPipe,
    FieldErrorsComponent,
    SeriesChartComponent,
    CardComponent,
    ButtonDirective,
    BadgeDirective,
    DataTableDirective,
  ],
  templateUrl: './compound.component.html',
  styleUrl: './compound.component.scss',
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

  /**
   * ⚠️ O `label` do eixo X é o ANO decorrido, não o mês.
   *
   * A série tem até 480 pontos; rotular meses daria "mês 137", que não diz
   * nada a quem projeta. O gráfico escolhe até seis marcas, e em anos elas
   * caem em números redondos. Meses abaixo de um ano ficam sem rótulo — no
   * horizonte curto o eixo já é curto.
   */
  protected readonly points = computed<ChartPoint[]>(() =>
    (this.result()?.series ?? []).map((point) => ({
      x: point.month,
      label:
        point.month % 12 === 0 ? `${point.month / 12} ano${point.month === 12 ? '' : 's'}` : '',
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
  if (error.status === 0) return 'Não foi possível conectar. Verifique sua internet.';
  const raw = (error.error as { message?: unknown } | null)?.message;
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) return raw.filter((m): m is string => typeof m === 'string').join(' ');
  return 'Não foi possível projetar.';
}
