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
import { MonthPickerComponent } from '../../../shared/components/month-picker.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { CategoriesService } from '../../../core/services/categories.service';
import { AccountsService } from '../../../core/services/accounts.service';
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
import { CardComponent } from '../../../shared/components/card.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state.component';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { BadgeDirective } from '../../../shared/directives/badge.directive';
import { SignedValueComponent } from '../../../shared/components/signed-value.component';
import { DataTableDirective } from '../../../shared/directives/data-table.directive';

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
  imports: [
    MonthPickerComponent,
    ModalComponent,
    MoneyPipe,
    TransactionFormComponent,
    CardComponent,
    EmptyStateComponent,
    ButtonDirective,
    BadgeDirective,
    DataTableDirective,
    SignedValueComponent,
  ],
  templateUrl: './transactions.component.html',
  styleUrl: './transactions.component.scss',
})
export class TransactionsComponent {
  private readonly service = inject(TransactionsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly categories = inject(CategoriesService);
  /**
   * A lista de contas decide o estado vazio: sem conta ativa, lançar é
   * impossível, e o botão levaria a um formulário que a API recusaria.
   */
  protected readonly accounts = inject(AccountsService);

  private readonly params = toSignal(this.route.queryParamMap);
  protected readonly month = computed(() => safeMonth(this.params()?.get('month')));
  protected readonly label = computed(() => monthLabel(this.month()));
  /**
   * Recorte por categoria, vindo da URL. É o que permite ir do limite
   * estourado no orçamento direto para os lançamentos que o estouraram.
   */
  protected readonly categoryId = computed(() => this.params()?.get('categoryId') ?? '');
  protected readonly categoryName = computed(
    () =>
      this.categories.categories().find((category) => category.id === this.categoryId())?.name ??
      '',
  );

  protected readonly items = signal<Transaction[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly actionError = signal('');
  protected readonly busy = signal(false);

  /**
   * `?novo=1` abre o formulário direto — é como o botão flutuante do mobile
   * entrega quem tocou em "novo lançamento", sem obrigar a pessoa a achar o
   * botão na tela. Mesmo contrato do `?novo=1` da renda fixa.
   */
  private readonly openByLink = computed(() => this.params()?.get('novo') === '1');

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
    // Trocar de mês ou de recorte pela URL (setas, seletor, voltar do
    // navegador, link de outra tela) recarrega.
    effect(() => this.load(this.month(), this.categoryId()));
    // Quem chegou pelo botão flutuante já entra com o formulário aberto.
    effect(() => {
      if (this.openByLink()) this.formMode.set('create');
    });
    this.categories.ensureLoaded();
    this.accounts.ensureLoaded();
  }

  protected clearCategory(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { categoryId: null },
      queryParamsHandling: 'merge',
    });
  }

  private load(month: string, categoryId = ''): void {
    this.loading.set(true);
    this.loadError.set('');
    this.service.list({ month, ...(categoryId ? { categoryId } : {}) }).subscribe({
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
    this.load(this.month(), this.categoryId());
  }

  protected step(delta: number): void {
    this.goTo(shiftMonth(this.month(), delta));
  }

  protected pick(month: string): void {
    this.goTo(month);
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
    // O parâmetro sai da URL ao fechar: deixá-lo lá faria o formulário voltar
    // sozinho no F5, e o endereço passaria a mentir sobre o estado da tela.
    if (this.openByLink()) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { novo: null },
        queryParamsHandling: 'merge',
      });
    }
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
