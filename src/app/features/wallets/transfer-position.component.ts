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
import { Position } from '../../core/models/portfolio.models';
import { Wallet } from '../../core/models/wallet.models';
import { ModalComponent } from '../../shared/components/modal.component';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { QuantityPipe } from '../../shared/pipes/quantity.pipe';
import { WalletsService } from '../../core/services/wallets.service';
import { ButtonDirective } from '../../shared/directives/button.directive';
import { TermComponent } from '../../shared/components/term.component';

/**
 * Mover uma posição de carteira.
 *
 * É a ação mais propensa a mal-entendido da feature: quem vê "transferir" pensa
 * em vender e recomprar. Por isso o modal diz, com todas as letras, que nada é
 * comprado nem vendido, e nomeia o custodiante — o papel continua exatamente
 * onde estava; o que muda é só o rótulo de intenção.
 *
 * Não existe campo de quantidade de propósito: a posição vai inteira, porque a
 * API recusa dividir o mesmo par ativo+custodiante entre carteiras. A ausência
 * do campo é explicada onde o usuário tentaria usá-lo.
 */
@Component({
  selector: 'app-transfer-position',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TermComponent,
    ReactiveFormsModule,
    ModalComponent,
    MoneyPipe,
    QuantityPipe,
    ButtonDirective,
  ],
  templateUrl: './transfer-position.component.html',
  styleUrl: './transfer-position.component.scss',
})
export class TransferPositionComponent {
  readonly position = input.required<Position>();
  readonly origin = input.required<Wallet>();

  readonly moved = output<Wallet>();
  readonly dismissed = output<void>();

  private readonly service = inject(WalletsService);

  protected readonly target = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required],
  });

  protected readonly saving = signal(false);
  protected readonly error = signal('');

  /** A carteira de origem não é destino de si mesma. */
  protected readonly options = computed(() =>
    this.service.wallets().filter((wallet) => wallet.id !== this.origin().id),
  );

  protected transfer(): void {
    if (this.target.invalid || this.saving()) return;
    const destination = this.service.wallets().find((wallet) => wallet.id === this.target.value);
    if (!destination) return;

    this.saving.set(true);
    this.error.set('');
    this.service
      .transferPosition({
        assetId: this.position().asset.id,
        custodianId: this.position().custodian.id,
        targetWalletId: destination.id,
      })
      .subscribe({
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
  if (!(error instanceof HttpErrorResponse)) return 'Não foi possível mover a posição.';
  if (error.status === 0) return 'Não foi possível falar com a API. Verifique sua conexão.';
  const raw = (error.error as { message?: unknown } | null)?.message;
  return typeof raw === 'string' ? raw : 'Não foi possível mover a posição.';
}
