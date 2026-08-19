import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Transaction, TransactionStatus } from '../../../core/models/cash-flow.models';
import { ModalComponent } from '../../../shared/components/modal.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { CategoriesService } from '../services/categories.service';
import { TransactionsService, seriesRootId } from '../../../core/services/transactions.service';
import {
  fullDate,
  monthLabel,
  safeMonth,
  shiftMonth,
  shortDate,
} from '../../../shared/format/month';
import { describeTransactionError } from '../utils/transaction-errors';
import { TransactionFormComponent, TransactionFormMode } from './transaction-form.component';

const STATUS_LABEL: Record<TransactionStatus, string> = {
  PENDING: 'Pendente',
  PAID: 'Paga',
  CANCELED: 'Cancelada',
};

/** Ação destrutiva aguardando confirmação. */
interface Confirmation {
  action: 'cancel' | 'delete';
  transaction: Transaction;
}

@Component({
  selector: 'app-transactions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ModalComponent, MoneyPipe, TransactionFormComponent],
  template: `
    <header class="page-header">
      <div class="month-nav">
        <button type="button" class="btn secondary" aria-label="Mês anterior" (click)="step(-1)">
          ‹
        </button>
        <h1>{{ label() }}</h1>
        <button type="button" class="btn secondary" aria-label="Próximo mês" (click)="step(1)">
          ›
        </button>
        <input type="month" [value]="month()" aria-label="Escolher mês" (change)="pick($event)" />
      </div>
      <button type="button" class="btn" (click)="openCreate()">Novo lançamento</button>
    </header>

    @if (actionError()) {
      <p class="form-error" role="alert">{{ actionError() }}</p>
    }

    @if (loading()) {
      <p class="muted">Carregando…</p>
    } @else if (loadError()) {
      <p class="form-error" role="alert">{{ loadError() }}</p>
    } @else if (items().length === 0) {
      <div class="empty-state">
        <h2>Nada lançado em {{ label().toLowerCase() }}</h2>
        <p>
          Receitas e despesas aparecem aqui pelo mês de competência. Uma compra parcelada é lançada
          uma vez e a API a desmembra em parcelas mensais — cada mês mostra só a parcela dele.
        </p>
        <button type="button" class="btn" (click)="openCreate()">Novo lançamento</button>
      </div>
    } @else {
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Venc.</th>
              <th>Descrição</th>
              <th>Categoria</th>
              <th class="numeric">Valor</th>
              <th>Situação</th>
              <th class="numeric">Ações</th>
            </tr>
          </thead>
          <tbody>
            @for (item of items(); track item.id) {
              <tr [class.canceled]="item.status === 'CANCELED'">
                <td>{{ due(item) }}</td>
                <td>
                  <span class="description">{{ item.description }}</span>
                  @if (item.installmentTotal > 1) {
                    <button
                      type="button"
                      class="badge installment"
                      [attr.aria-label]="
                        'Parcela ' +
                        item.installmentNumber +
                        ' de ' +
                        item.installmentTotal +
                        ' — ver série'
                      "
                      (click)="openSeries(item)"
                    >
                      {{ item.installmentNumber }}/{{ item.installmentTotal }}
                    </button>
                    @if (item.installmentPlanAmount) {
                      <span class="hint-inline">
                        plano de {{ item.installmentPlanAmount | money }}
                      </span>
                    }
                  }
                </td>
                <td>{{ item.categoryNameSnapshot }}</td>
                <td class="numeric" [class.income]="item.type === 'INCOME'">
                  {{ item.type === 'INCOME' ? '+' : '−' }} {{ item.amount | money }}
                </td>
                <td>
                  <span class="status" [class]="item.status.toLowerCase()">
                    {{ statusLabel(item.status) }}
                  </span>
                  @if (item.paidAt) {
                    <span class="hint-inline">em {{ paidOn(item) }}</span>
                  }
                </td>
                <td class="numeric actions">
                  <!-- Só aparecem as ações que a API aceita neste estado: paga
                       não edita, não cancela e não exclui. -->
                  @if (item.status === 'PENDING') {
                    <button type="button" class="btn link" (click)="pay(item)">Pagar</button>
                    <button type="button" class="btn link" (click)="openEdit(item)">Editar</button>
                    @if (item.installmentTotal > 1) {
                      <button type="button" class="btn link" (click)="openSeriesEdit(item)">
                        Editar série
                      </button>
                    }
                    <button
                      type="button"
                      class="btn link"
                      (click)="confirming.set({ action: 'cancel', transaction: item })"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      class="btn link danger-link"
                      (click)="confirming.set({ action: 'delete', transaction: item })"
                    >
                      Excluir
                    </button>
                  } @else if (item.status === 'PAID') {
                    <span class="muted">Paga — não pode ser editada nem excluída</span>
                  } @else {
                    <span class="muted">—</span>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }

    @if (formMode(); as mode) {
      <app-transaction-form
        [mode]="mode"
        [transaction]="editing()"
        [month]="month()"
        (saved)="onSaved()"
        (dismissed)="closeForm()"
      />
    }

    @if (confirming(); as target) {
      <app-modal
        [title]="target.action === 'delete' ? 'Excluir lançamento' : 'Cancelar lançamento'"
        (dismiss)="confirming.set(null)"
      >
        <p>
          {{ target.action === 'delete' ? 'Excluir' : 'Cancelar' }}
          <strong>{{ target.transaction.description }}</strong>
          ({{ target.transaction.amount | money }})?
        </p>
        @if (target.transaction.installmentTotal > 1) {
          <p class="muted">
            Afeta apenas a parcela {{ target.transaction.installmentNumber }} de
            {{ target.transaction.installmentTotal }}. As outras parcelas continuam como estão.
          </p>
        }
        <div class="form-actions">
          <button type="button" class="btn secondary" (click)="confirming.set(null)">Voltar</button>
          <button type="button" class="btn danger" [disabled]="busy()" (click)="confirm(target)">
            {{ target.action === 'delete' ? 'Excluir' : 'Cancelar lançamento' }}
          </button>
        </div>
      </app-modal>
    }

    @if (seriesOf(); as origin) {
      <app-modal title="Parcelas da série" (dismiss)="seriesOf.set(null)">
        <p class="muted">
          {{ origin.description }} — {{ origin.installmentTotal }} parcelas.
          @if (planAmount(); as plan) {
            Total do plano: {{ plan | money }}.
          }
        </p>
        @if (seriesLoading()) {
          <p class="muted">Carregando parcelas…</p>
        } @else if (seriesError()) {
          <p class="form-error" role="alert">{{ seriesError() }}</p>
        } @else {
          <ul class="series">
            @for (parcel of series(); track parcel.id) {
              <li [class.current]="parcel.id === origin.id">
                <span class="badge"
                  >{{ parcel.installmentNumber }}/{{ parcel.installmentTotal }}</span
                >
                <span>{{ due(parcel) }}</span>
                <span class="numeric">{{ parcel.amount | money }}</span>
                <span class="status" [class]="parcel.status.toLowerCase()">
                  {{ statusLabel(parcel.status) }}
                </span>
              </li>
            }
          </ul>
        }
        <div class="form-actions">
          <button type="button" class="btn secondary" (click)="seriesOf.set(null)">Fechar</button>
        </div>
      </app-modal>
    }
  `,
  styles: `
    .month-nav {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .month-nav h1 {
      min-width: 11rem;
      margin: 0;
      font-size: 1.375rem;
    }
    .month-nav .btn {
      padding: 0.35rem 0.7rem;
      font-size: 1rem;
    }
    .month-nav input {
      padding: 0.4rem 0.5rem;
      border: 1px solid #d1d5db;
      border-radius: 8px;
      font-family: inherit;
      font-size: 0.875rem;
    }
    td .description {
      margin-right: 0.5rem;
    }
    .badge.installment {
      border: 0;
      cursor: pointer;
      font-family: inherit;
    }
    .hint-inline {
      margin-left: 0.5rem;
      color: #6b7280;
      font-size: 0.8125rem;
    }
    td.income {
      color: #047857;
    }
    tr.canceled td {
      color: #9ca3af;
      text-decoration: line-through;
    }
    tr.canceled td.actions {
      text-decoration: none;
    }
    td.actions {
      white-space: nowrap;
    }
    td.actions .btn.link + .btn.link {
      margin-left: 0.75rem;
    }
    .btn.link.danger-link {
      color: #b3261e;
    }
    .status {
      font-size: 0.8125rem;
      font-weight: 600;
    }
    .status.pending {
      color: #b45309;
    }
    .status.paid {
      color: #047857;
    }
    .status.canceled {
      color: #6b7280;
    }
    ul.series {
      margin: 0;
      padding: 0;
      list-style: none;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
    }
    ul.series li {
      display: grid;
      grid-template-columns: 3.5rem 1fr auto 5.5rem;
      gap: 0.75rem;
      align-items: center;
      padding: 0.5rem 0.75rem;
      border-bottom: 1px solid #f1f3f5;
      font-size: 0.875rem;
    }
    ul.series li:last-child {
      border-bottom: 0;
    }
    ul.series li.current {
      background: #eff6ff;
    }
    ul.series .numeric {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class TransactionsComponent {
  private readonly service = inject(TransactionsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly categories = inject(CategoriesService);

  private readonly params = toSignal(this.route.queryParamMap);
  protected readonly month = computed(() => safeMonth(this.params()?.get('month')));
  protected readonly label = computed(() => monthLabel(this.month()));

  protected readonly items = signal<Transaction[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly actionError = signal('');
  protected readonly busy = signal(false);

  protected readonly formMode = signal<TransactionFormMode | null>(null);
  protected readonly editing = signal<Transaction | null>(null);
  protected readonly confirming = signal<Confirmation | null>(null);

  protected readonly seriesOf = signal<Transaction | null>(null);
  protected readonly series = signal<Transaction[]>([]);
  protected readonly seriesLoading = signal(false);
  protected readonly seriesError = signal('');
  /** O total do plano só existe na primeira parcela (contrato da API). */
  protected readonly planAmount = computed(
    () =>
      this.series().find((parcel) => parcel.installmentPlanAmount)?.installmentPlanAmount ?? null,
  );

  protected readonly statusLabel = (status: TransactionStatus) => STATUS_LABEL[status];
  protected readonly due = (item: Transaction) => shortDate(item.dueDate);
  protected readonly paidOn = (item: Transaction) => fullDate(item.paidAt ?? '');

  constructor() {
    // Trocar de mês pela URL (setas, seletor, voltar do navegador) recarrega.
    effect(() => this.load(this.month()));
    this.categories.ensureLoaded();
  }

  private load(month: string): void {
    this.loading.set(true);
    this.loadError.set('');
    this.service.list({ month }).subscribe({
      next: (transactions) => {
        this.items.set(transactions);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível carregar os lançamentos deste mês.');
      },
    });
  }

  private reload(): void {
    this.load(this.month());
  }

  protected step(delta: number): void {
    this.goTo(shiftMonth(this.month(), delta));
  }

  protected pick(event: Event): void {
    this.goTo(safeMonth((event.target as HTMLInputElement).value));
  }

  private goTo(month: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { month },
      queryParamsHandling: 'merge',
    });
  }

  protected openCreate(): void {
    this.editing.set(null);
    this.formMode.set('create');
  }

  protected openEdit(item: Transaction): void {
    this.editing.set(item);
    this.formMode.set('edit');
  }

  protected openSeriesEdit(item: Transaction): void {
    this.editing.set(item);
    this.formMode.set('series');
  }

  protected closeForm(): void {
    this.formMode.set(null);
    this.editing.set(null);
  }

  protected onSaved(): void {
    this.closeForm();
    this.actionError.set('');
    this.reload();
  }

  protected pay(item: Transaction): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.actionError.set('');
    this.service.markPaid(item.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.actionError.set(
          describeTransactionError(error, 'Não foi possível marcar o lançamento como pago.'),
        );
      },
    });
  }

  protected confirm(target: Confirmation): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.actionError.set('');
    const request =
      target.action === 'delete'
        ? this.service.remove(target.transaction.id)
        : this.service.cancel(target.transaction.id);

    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.confirming.set(null);
        this.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.confirming.set(null);
        this.actionError.set(
          describeTransactionError(
            error,
            target.action === 'delete'
              ? 'Não foi possível excluir o lançamento.'
              : 'Não foi possível cancelar o lançamento.',
          ),
        );
      },
    });
  }

  /**
   * A lista do mês nunca repete uma série — cada parcela cai no seu mês de
   * competência. Ver a série inteira é, portanto, uma consulta à parte, sob
   * demanda (ver `TransactionsService.series`).
   */
  protected openSeries(item: Transaction): void {
    this.seriesOf.set(item);
    this.series.set([]);
    this.seriesError.set('');
    this.seriesLoading.set(true);
    this.service.series(seriesRootId(item)).subscribe({
      next: (parcels) => {
        this.series.set(parcels);
        this.seriesLoading.set(false);
      },
      error: () => {
        this.seriesLoading.set(false);
        this.seriesError.set('Não foi possível carregar as parcelas desta série.');
      },
    });
  }
}
