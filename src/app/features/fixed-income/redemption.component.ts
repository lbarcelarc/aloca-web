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
  imports: [ReactiveFormsModule, ModalComponent, MoneyPipe],
  template: `
    <app-modal
      [title]="confirming() ? 'Confirmar resgate' : 'Simular resgate'"
      (dismiss)="dismissed.emit()"
    >
      <p class="subject">
        <span class="badge">{{ application().paperType }}</span>
        {{ custodianName() }} · aplicado em {{ appliedOn() }} ·
        {{ application().principal | money }}
      </p>

      @if (!confirming()) {
        <div class="field date">
          <label for="redemption-date">Data do resgate</label>
          <div class="row">
            <input
              id="redemption-date"
              type="date"
              [formControl]="date"
              [min]="minDate()"
              (change)="simulate()"
            />
            <button type="button" class="btn secondary" [disabled]="loading()" (click)="simulate()">
              Simular
            </button>
          </div>
          <span class="hint"
            >A simulação não altera nada — nada é registrado até você confirmar.</span
          >
        </div>
      }

      @if (error()) {
        <p class="form-error" role="alert">{{ error() }}</p>
      }

      @if (loading()) {
        <p class="muted">Calculando…</p>
      } @else if (result(); as simulation) {
        @if (exemption()) {
          <p class="exempt">{{ exemption() }}</p>
        }

        <dl class="cascade">
          <div>
            <dt>Principal</dt>
            <dd>{{ application().principal | money }}</dd>
          </div>
          <div>
            <dt>
              Rendimento no período
              <span class="note">{{ simulation.daysElapsed }} dias de aplicação</span>
            </dt>
            <dd>{{ simulation.grossYield | money }}</dd>
          </div>
          <div class="subtotal">
            <dt>Valor bruto</dt>
            <dd>{{ simulation.grossValue | money }}</dd>
          </div>

          @if (!exempt()) {
            <div class="deduction">
              <dt>
                IOF retido
                <span class="rate">{{ rate(simulation.iofRate) }} do rendimento</span>
                <span class="note">{{ iofExplanation() }}</span>
              </dt>
              <dd>
                {{ charged(simulation.iofWithheld) ? '− ' : ''
                }}{{ simulation.iofWithheld | money }}
              </dd>
            </div>
            <div class="deduction">
              <dt>
                IR retido
                <span class="rate">{{ rate(simulation.irRate) }}</span>
                <span class="note">{{ irExplanation() }}</span>
              </dt>
              <dd>
                {{ charged(simulation.irWithheld) ? '− ' : '' }}{{ simulation.irWithheld | money }}
              </dd>
            </div>
          }

          <div class="total">
            <dt>Valor líquido</dt>
            <dd>{{ simulation.netValue | money }}</dd>
          </div>
        </dl>

        @if (confirming()) {
          <div class="warning" role="alert">
            <strong>O resgate é irreversível.</strong>
            A aplicação passa para RESGATADA com os valores acima, na data
            {{ chosenOn() }}, e não pode voltar a render nem ser excluída.
          </div>
          <div class="form-actions">
            <button
              type="button"
              class="btn secondary"
              [disabled]="saving()"
              (click)="confirming.set(false)"
            >
              Voltar para a simulação
            </button>
            <button type="button" class="btn danger" [disabled]="saving()" (click)="redeem()">
              {{ saving() ? 'Registrando…' : 'Confirmar resgate' }}
            </button>
          </div>
        } @else {
          <div class="form-actions">
            <button type="button" class="btn secondary" (click)="dismissed.emit()">Fechar</button>
            <button type="button" class="btn" (click)="confirming.set(true)">
              Registrar resgate nesta data
            </button>
          </div>
        }
      }
    </app-modal>
  `,
  styles: `
    .subject {
      margin: 0 0 1rem;
      color: #4b5563;
      font-size: 0.875rem;
    }
    .field.date .row {
      display: flex;
      gap: 0.5rem;
    }
    .field.date input {
      flex: 1;
    }
    .exempt {
      margin: 0 0 1rem;
      padding: 0.75rem 1rem;
      border: 1px solid #a7f3d0;
      border-radius: 8px;
      background: #ecfdf5;
      color: #065f46;
      font-size: 0.875rem;
    }
    dl.cascade {
      margin: 0 0 1rem;
    }
    dl.cascade > div {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.5rem 0;
    }
    dl.cascade dt {
      font-size: 0.9375rem;
    }
    dl.cascade dd {
      margin: 0;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .rate,
    .note {
      display: block;
      color: #6b7280;
      font-size: 0.75rem;
    }
    .rate {
      font-weight: 600;
      color: #4b5563;
    }
    .subtotal {
      border-top: 1px solid #e5e7eb;
      font-weight: 600;
    }
    .deduction dd {
      color: #b3261e;
    }
    .total {
      border-top: 2px solid #111827;
      font-size: 1.125rem;
      font-weight: 700;
    }
    .warning {
      margin: 0 0 1rem;
      padding: 0.75rem 1rem;
      border: 1px solid #f2b8b5;
      border-radius: 8px;
      background: #fdeceb;
      color: #7f1d1d;
      font-size: 0.875rem;
    }
  `,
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
