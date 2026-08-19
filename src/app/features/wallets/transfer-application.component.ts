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
import { ButtonDirective } from '../../shared/directives/button.directive';
import { BadgeDirective } from '../../shared/directives/badge.directive';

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
  imports: [ReactiveFormsModule, ModalComponent, MoneyPipe, ButtonDirective, BadgeDirective],
  templateUrl: './transfer-application.component.html',
  styleUrl: './transfer-application.component.scss',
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
