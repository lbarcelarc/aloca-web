import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import {
  FixedIncomeApplication,
  RedemptionSimulation,
} from '../../core/models/fixed-income.models';
import { ModalComponent } from '../../shared/components/modal.component';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { FixedIncomeService } from './services/fixed-income.service';
import { exemptionNote, formatRate, hasCharge, iofNote, irNote, isExempt } from './utils/tax-notes';
import { today } from './application-form.component';
import { ButtonDirective } from '../../shared/directives/button.directive';
import { BadgeDirective } from '../../shared/directives/badge.directive';
import { TermComponent } from '../../shared/components/term.component';

/**
 * Simulação de resgate e, a partir dela, o resgate efetivo.
 *
 * A tela existe para responder uma pergunta: quanto do bruto sobra depois do
 * imposto. Por isso o resultado é uma cascata — principal e rendimento formam o
 * bruto, IOF e IR descem dele, e o líquido fecha embaixo — e cada dedução vem
 * com o motivo ao lado, não num rodapé.
 *
 * Nenhum valor é calculado aqui: principal vem do cadastro, todo o resto vem da
 * simulação da API.
 */
@Component({
  selector: 'app-redemption',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TermComponent,
    ReactiveFormsModule,
    ModalComponent,
    MoneyPipe,
    ButtonDirective,
    BadgeDirective,
  ],
  templateUrl: './redemption.component.html',
  styleUrl: './redemption.component.scss',
})
export class RedemptionComponent implements OnInit {
  readonly application = input.required<FixedIncomeApplication>();
  readonly custodianName = input<string>('—');

  readonly redeemed = output<FixedIncomeApplication>();
  readonly dismissed = output<void>();

  private readonly service = inject(FixedIncomeService);

  protected readonly date = new FormControl(today(), {
    nonNullable: true,
    validators: [Validators.required],
  });

  protected readonly result = signal<RedemptionSimulation | null>(null);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly confirming = signal(false);

  protected readonly exempt = computed(() => isExempt(this.application().paperType));
  protected readonly exemption = computed(() => exemptionNote(this.application().paperType));
  protected readonly appliedOn = computed(() => brDate(this.application().applicationDate));
  protected readonly chosenOn = computed(() => brDate(this.date.value));
  /** A API recusa resgate na data da aplicação ou antes dela. */
  protected readonly minDate = computed(() => nextDay(this.application().applicationDate));

  protected readonly iofExplanation = computed(() => {
    const simulation = this.result();
    if (!simulation) return '';
    return iofNote(this.application().paperType, simulation.daysElapsed, simulation.iofWithheld);
  });

  protected readonly irExplanation = computed(() => {
    const simulation = this.result();
    if (!simulation) return '';
    return irNote(this.application().paperType, simulation.irRate, simulation.iofWithheld);
  });

  protected readonly rate = formatRate;
  protected readonly charged = hasCharge;

  ngOnInit(): void {
    this.simulate();
  }

  protected simulate(): void {
    if (this.date.invalid || this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    this.confirming.set(false);
    this.service.simulate(this.application().id, this.date.value).subscribe({
      next: (simulation) => {
        this.result.set(simulation);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.result.set(null);
        this.error.set(describe(error, 'Não foi possível simular o resgate.'));
      },
    });
  }

  /** Resgata na **mesma data** simulada: o que foi confirmado é o que persiste. */
  protected redeem(): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.service.redeem(this.application().id, this.date.value).subscribe({
      next: (application) => {
        this.saving.set(false);
        this.redeemed.emit(application);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.confirming.set(false);
        this.error.set(describe(error, 'Não foi possível registrar o resgate.'));
      },
    });
  }
}

/** `YYYY-MM-DD` → `dd/mm/aaaa`, sem reinterpretar fuso. */
function brDate(date: string): string {
  const [year, month, day] = date.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

/** Dia seguinte a uma data ISO, para o `min` do seletor. */
function nextDay(date: string): string {
  const [year, month, day] = date.slice(0, 10).split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return next.toISOString().slice(0, 10);
}

/** A API recusa em português e com frase única; ela é melhor que um genérico. */
function describe(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;
  if (error.status === 0) return 'Não foi possível falar com a API. Verifique sua conexão.';
  const raw = (error.error as { message?: unknown } | null)?.message;
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) return raw.filter((m): m is string => typeof m === 'string').join(' ');
  return fallback;
}
