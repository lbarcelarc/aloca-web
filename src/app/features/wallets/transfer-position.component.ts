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
  imports: [ReactiveFormsModule, ModalComponent, MoneyPipe, QuantityPipe],
  template: `
    <app-modal title="Mover posição para outra carteira" (dismiss)="dismissed.emit()">
      @if (error()) {
        <p class="form-error" role="alert">{{ error() }}</p>
      }

      <p class="subject">
        <strong>{{ position().asset.ticker }}</strong>
        {{ position().quantity | quantity }} · {{ position().custodian.name }}
        <span class="cost">custo {{ position().totalCost | money }}</span>
      </p>

      <div class="field">
        <label for="transfer-origin">De</label>
        <input id="transfer-origin" type="text" [value]="origin().name" disabled />
      </div>

      <div class="field">
        <label for="transfer-target">Para</label>
        <select id="transfer-target" [formControl]="target">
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
          <strong>Isto é só reorganização, não é venda nem recompra.</strong>
          Não gera imposto, não altera o preço médio e não movimenta dinheiro.
        </p>
        <p>
          O papel continua depositado na <strong>{{ position().custodian.name }}</strong> — o que
          muda é apenas para que você separou esse dinheiro.
        </p>
      </div>

      <p class="whole muted">
        A posição vai inteira: {{ position().quantity | quantity }} {{ position().asset.ticker }} da
        {{ position().custodian.name }}. A mesma posição não pode ficar dividida entre duas
        carteiras.
      </p>

      <div class="form-actions">
        <button type="button" class="btn secondary" (click)="dismissed.emit()">Cancelar</button>
        <button
          type="button"
          class="btn"
          [disabled]="target.invalid || saving()"
          (click)="transfer()"
        >
          {{ saving() ? 'Movendo…' : 'Mover posição' }}
        </button>
      </div>
    </app-modal>
  `,
  styles: `
    .subject {
      margin: 0 0 1rem;
      font-size: 0.9375rem;
    }
    .subject .cost {
      display: block;
      color: #6b7280;
      font-size: 0.8125rem;
    }
    .explain {
      margin: 0.5rem 0 0.75rem;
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
    .whole {
      margin: 0;
      font-size: 0.8125rem;
    }
  `,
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
