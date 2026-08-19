import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Operation, OperationFilters, OperationType } from '../../../core/models/portfolio.models';
import { formatMoney, formatQuantity } from '../../../shared/format/decimal-format';
import { AssetsService } from '../../../core/services/assets.service';
import { CustodiansService } from '../../../core/services/custodians.service';
import { CardComponent } from '../../../shared/components/card.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state.component';
import { SkeletonComponent } from '../../../shared/components/skeleton.component';
import { BadgeDirective, BadgeTone } from '../../../shared/directives/badge.directive';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { DataTableDirective } from '../../../shared/directives/data-table.directive';
import { ToastService } from '../../../core/services/toast.service';
import { OperationsService } from '../services/operations.service';
import { OPERATION_TYPE_LABELS, OPERATION_TYPES } from './operation-fields';

/**
 * Ledger de operações. Diferente de `/portfolio/positions`, a API devolve aqui
 * só `assetId`/`custodianId`, então o nome é resolvido no cliente a partir das
 * listas já carregadas.
 *
 * OS FILTROS VIVEM NA URL (`?assetId=…&custodianId=…&type=…`). Isso os torna
 * linkáveis — é o que permite "ver as operações deste ativo" a partir da
 * posição e da carteira — e faz o estado sobreviver ao F5, como o mês do fluxo
 * de caixa já fazia.
 */
@Component({
  selector: 'app-operations',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    CardComponent,
    EmptyStateComponent,
    SkeletonComponent,
    BadgeDirective,
    ButtonDirective,
    DataTableDirective,
  ],
  templateUrl: './operations.component.html',
  styleUrl: './operations.component.scss',
})
export class OperationsComponent {
  private readonly service = inject(OperationsService);
  private readonly toasts = inject(ToastService);
  protected readonly assets = inject(AssetsService);
  protected readonly custodians = inject(CustodiansService);
  protected readonly types = OPERATION_TYPES;

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.queryParamMap);

  protected readonly filterAsset = computed(() => this.params()?.get('assetId') ?? '');
  protected readonly filterCustodian = computed(() => this.params()?.get('custodianId') ?? '');
  protected readonly filterType = computed(() => this.params()?.get('type') ?? '');

  protected readonly operations = signal<Operation[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');

  protected readonly hasFilters = computed(
    () => !!(this.filterAsset() || this.filterCustodian() || this.filterType()),
  );

  /** Nome do ativo filtrado, para o aviso de "mostrando só isto". */
  protected readonly filteredAsset = computed(
    () => this.assets.assets().find((asset) => asset.id === this.filterAsset())?.ticker ?? '',
  );

  protected readonly filteredCustodian = computed(
    () =>
      this.custodians.custodians().find((item) => item.id === this.filterCustodian())?.name ?? '',
  );

  /** O que falta cadastrar antes de registrar a primeira operação. */
  protected readonly missingSetup = computed(() => {
    const semCorretora = this.custodians.custodians().length === 0;
    const semAtivo = this.assets.assets().length === 0;
    if (semCorretora && semAtivo) return 'uma corretora e um ativo';
    if (semCorretora) return 'uma corretora';
    if (semAtivo) return 'um ativo';
    return '';
  });

  protected readonly setupLink = computed(() =>
    this.custodians.custodians().length === 0 ? '/portfolio/custodians' : '/portfolio/assets',
  );

  protected readonly setupLabel = computed(() =>
    this.custodians.custodians().length === 0 ? 'Cadastrar corretora' : 'Cadastrar ativo',
  );

  constructor() {
    this.assets.list().subscribe({ error: () => undefined });
    this.custodians.list().subscribe({ error: () => undefined });
    // A URL é a fonte do filtro: mudar de link recarrega sozinho.
    effect(() => {
      this.params();
      this.load();
    });
  }

  /** Muda o filtro pela URL, e não por estado local, para continuar linkável. */
  protected setFilter(key: 'assetId' | 'custodianId' | 'type', value: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { [key]: value || null },
      queryParamsHandling: 'merge',
    });
  }

  protected clearFilters(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { assetId: null, custodianId: null, type: null },
      queryParamsHandling: 'merge',
    });
  }

  /**
   * Cor do selo por natureza da operação — reforço visual apenas: o rótulo
   * ("Compra", "Venda") já diz o que é, e continua legível sem cor nenhuma.
   */
  protected tone(type: OperationType): BadgeTone {
    if (type === 'BUY') return 'positive';
    if (type === 'SELL') return 'negative';
    return 'neutral';
  }

  protected label(type: OperationType): string {
    return OPERATION_TYPE_LABELS[type];
  }

  protected tickerOf(operation: Operation): string {
    return this.assets.assets().find((a) => a.id === operation.assetId)?.ticker ?? '—';
  }

  protected custodianOf(operation: Operation): string {
    return this.custodians.custodians().find((c) => c.id === operation.custodianId)?.name ?? '—';
  }

  /** Cada tipo guarda a quantidade num campo diferente. */
  protected quantityOf(operation: Operation): string {
    if (operation.type === 'SPLIT' || operation.type === 'REVERSE_SPLIT') {
      return `${operation.splitRatioFrom} : ${operation.splitRatioTo}`;
    }
    if (operation.type === 'BONUS') return formatQuantity(operation.bonusQuantity);
    return formatQuantity(operation.quantity);
  }

  /** Idem para o valor: preço unitário, custo da bonificação ou total recebido. */
  protected valueOf(operation: Operation): string {
    if (operation.type === 'DIVIDEND' || operation.type === 'JCP') {
      return formatMoney(operation.totalAmount);
    }
    if (operation.type === 'BONUS') return formatMoney(operation.bonusCostValue);
    if (operation.type === 'SPLIT' || operation.type === 'REVERSE_SPLIT') return '—';
    return formatMoney(operation.unitPrice, 8);
  }

  protected formatDate(value: string): string {
    const [year, month, day] = value.slice(0, 10).split('-');
    return `${day}/${month}/${year}`;
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set('');
    const filters: OperationFilters = {};
    if (this.filterAsset()) filters.assetId = this.filterAsset();
    if (this.filterCustodian()) filters.custodianId = this.filterCustodian();
    if (this.filterType()) filters.type = this.filterType() as OperationType;

    this.service.list(filters).subscribe({
      next: (operations) => {
        this.operations.set(operations);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível carregar as operações.');
      },
    });
  }

  protected remove(operation: Operation): void {
    this.service.remove(operation.id).subscribe({
      next: () => {
        // Confirmação de algo que deu certo e saiu da vista: caso do toast.
        // O erro continua inline, porque precisa ficar na tela.
        this.toasts.show(`Operação de ${this.tickerOf(operation)} excluída.`, 'positive');
        this.load();
      },
      error: () => this.loadError.set('Não foi possível excluir a operação.'),
    });
  }
}
