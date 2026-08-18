import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { FixedIncomeApplication } from '../../core/models/fixed-income.models';
import { Wallet } from '../../core/models/wallet.models';
import { WalletsService } from '../../core/services/wallets.service';
import { ModalComponent } from '../../shared/components/modal.component';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { FixedIncomeService } from '../fixed-income/services/fixed-income.service';

/**
 * Mover uma aplicação de renda fixa de carteira.
 *
 * Mesma semântica da transferência de posição, e o texto diz o mesmo pelo
 * mesmo motivo: quem lê "transferir" pensa em resgatar e reaplicar. Não é —
 * a aplicação continua rendendo exatamente igual, com a mesma data, a mesma
 * taxa e o mesmo prazo para efeito de IR. O que muda é só o rótulo.
 */
@Component({
  selector: 'app-transfer-application',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ModalComponent, MoneyPipe],
  template: `
    <app-modal title="Mover aplicação para outra carteira" (dismiss)="dismissed.emit()">
      @if (error()) {
        <p class="form-error" role="alert">{{ error() }}</p>
      }

      <p class="subject">
        <span class="badge">{{ application().paperType }}</span>
        <strong>{{ application().principal | money }}</strong>
        <span class="sub">aplicado em {{ appliedOn() }}</span>
      </p>

      <div class="field">
        <label for="app-origin">De</label>
        <input id="app-origin" type="text" [value]="origin().name" disabled />
      </div>

      <div class="field">
        <label for="app-target">Para</label>
        <select id="app-target" [formControl]="target">
          <option value="">Selecione…</option>
          @for (wallet of options(); track wallet.id) {
            <option [value]="wallet.id">{{ wallet.name }}</option>
          }
        </select>
        @if (options().length === 0) {
          <span class="hint">Crie outra carteira para ter para onde mover.</span>
        }
      </div>

      <div class="explain">
        <p>
          <strong>Isto é só reorganização, não é resgate nem reaplicação.</strong>
          A aplicação continua rendendo do mesmo jeito, com a mesma data de aplicação e a mesma taxa
          contratada.
        </p>
        <p>
          Nada de imposto muda: o prazo que define a alíquota do IR conta desde a aplicação
          original, e o IOF também. O papel segue custodiado onde estava.
        </p>
      </div>

      <div class="form-actions">
        <button type="button" class="btn secondary" (click)="dismissed.emit()">Cancelar</button>
        <button
          type="button"
          class="btn"
          [disabled]="target.invalid || saving()"
          (click)="transfer()"
        >
          {{ saving() ? 'Movendo…' : 'Mover aplicação' }}
        </button>
      </div>
    </app-modal>
  `,
  styles: `
    .subject {
      margin: 0 0 1rem;
      font-size: 0.9375rem;
    }
    .subject strong {
      margin-left: 0.5rem;
    }
    .subject .sub {
      display: block;
      margin-top: 0.25rem;
      color: #6b7280;
      font-size: 0.8125rem;
    }
    .explain {
      margin: 0.5rem 0 0;
      padding: 0.75rem 1rem;
      border: 1px solid #bfdbfe;
      border-radius: 8px;
      background: #eff6ff;
      color: #1e3a8a;
      font-size: 0.875rem;
    }
    .explain p {
      margin: 0 0 0.5rem;
    }
    .explain p:last-child {
      margin-bottom: 0;
    }
  `,
})
export class TransferApplicationComponent {
  readonly application = input.required<FixedIncomeApplication>();
  readonly origin = input.required<Wallet>();

  readonly moved = output<Wallet>();
  readonly dismissed = output<void>();

  private readonly wallets = inject(WalletsService);
  private readonly fixedIncome = inject(FixedIncomeService);

  protected readonly target = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required],
  });

  protected readonly saving = signal(false);
  protected readonly error = signal('');

  protected readonly options = computed(() =>
    this.wallets.wallets().filter((wallet) => wallet.id !== this.origin().id),
  );

  protected readonly appliedOn = computed(() => {
    const [year, month, day] = this.application().applicationDate.slice(0, 10).split('-');
    return `${day}/${month}/${year}`;
  });

  protected transfer(): void {
    if (this.target.invalid || this.saving()) return;
    const destination = this.wallets.wallets().find((wallet) => wallet.id === this.target.value);
    if (!destination) return;

    this.saving.set(true);
    this.error.set('');
    this.fixedIncome.transferWallet(this.application().id, destination.id).subscribe({
      next: () => {
        this.saving.set(false);
        this.moved.emit(destination);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(describe(error));
      },
    });
  }
}

function describe(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) return 'Não foi possível mover a aplicação.';
  if (error.status === 0) return 'Não foi possível falar com a API. Verifique sua conexão.';
  const raw = (error.error as { message?: unknown } | null)?.message;
  return typeof raw === 'string' ? raw : 'Não foi possível mover a aplicação.';
}
