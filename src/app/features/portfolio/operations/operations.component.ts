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
import {
  CashMovementChange,
  Operation,
  OperationFilters,
  OperationType,
  UpdateOperationResult,
} from '../../../core/models/portfolio.models';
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
import { PatrimonyService } from '../../../core/services/patrimony.service';
import { OperationsService } from '../services/operations.service';
import { OperationEditComponent } from './operation-edit.component';
import { OPERATION_TYPE_LABELS, OPERATION_TYPES, isProvento } from './operation-fields';
import { toId } from '../../../shared/format/id';

/**
 * O que aconteceu com a transferência vinculada, em uma frase.
 *
 * `NONE` não vira frase: dizer "nada aconteceu com o caixa" numa operação que
 * nunca tocou no caixa é ruído. Os outros quatro viram, inclusive
 * `UNCHANGED` — quem corrigiu a data de uma compra que debita a conta quer
 * saber que o débito continua lá.
 */
/**
 * O que aconteceu com a linha de caixa, por tipo de linha.
 *
 * ⚠️ A PALAVRA "TRANSFERÊNCIA" NÃO SERVE PARA PROVENTO, e a mensagem era uma
 * só. Achado MEDINDO A TELA: depois de corrigir um dividendo, o banner dizia
 * "valor, data ou conta mudaram na transferência vinculada" sobre uma linha
 * que é `INCOME` — e a distinção entre as duas é justamente o que a tela
 * ensina duas telas atrás ("o provento entra como receita do mês, e não uma
 * transferência entre contas"). O app se contradizia em duas telas.
 *
 * O tipo vem do payload (`cashMovement.kind`), não de um `if` sobre o tipo da
 * operação: é a API que decide o que a linha É, e reproduzir a regra aqui
 * seria uma segunda fonte de verdade sobre a mesma coisa.
 */
const CASH_CHANGE_MESSAGES: Record<CashMovementChange, (linha: string) => string> = {
  NONE: () => '',
  CREATED: (linha) =>
    `O movimento de caixa foi CRIADO: a ${linha} vinculada já aparece nos seus lançamentos.`,
  UPDATED: (linha) =>
    `O movimento de caixa foi ATUALIZADO — valor, data ou conta mudaram na ${linha} vinculada.`,
  REMOVED: (linha) =>
    `O movimento de caixa foi REMOVIDO: a ${linha} vinculada saiu dos seus lançamentos e o saldo da conta mudou.`,
  UNCHANGED: () => 'O movimento de caixa continua como estava.',
};

/**
 * Ledger de operações. Diferente de `/portfolio/positions`, a API devolve aqui
 * só `assetId`/`custodianId`, então o nome é resolvido no cliente a partir das
 * listas já carregadas.
 *
 * A CORREÇÃO É DIÁLOGO NESTA TELA, e não rota própria: o que a API responde
 * ao `PATCH` (o que aconteceu com o caixa, se a série ficou obsoleta, se a
 * apuração pode ter mudado, se a linha saiu do lote de importação) pertence à
 * lista, que é onde a linha corrigida aparece logo em seguida.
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
    OperationEditComponent,
  ],
  templateUrl: './operations.component.html',
  styleUrl: './operations.component.scss',
})
export class OperationsComponent {
  private readonly service = inject(OperationsService);
  private readonly patrimony = inject(PatrimonyService);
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

  /** A operação sendo corrigida. `null` fecha o diálogo. */
  protected readonly editing = signal<Operation | null>(null);

  /**
   * O DESFECHO DA ÚLTIMA CORREÇÃO, e ele fica na tela até a próxima ação.
   *
   * Os dois avisos da resposta (`snapshotStaleWarning` e
   * `taxAssessmentWarning`) não regravam nada: um manda reconstruir a série,
   * o outro diz que um DARF já emitido pode ter mudado. Engolir os dois
   * devolve a divergência silenciosa que a edição existe para evitar — é o
   * mesmo tratamento do `staleMonthsWarning` da série de patrimônio.
   */
  protected readonly lastResult = signal<UpdateOperationResult | null>(null);
  protected readonly backfilling = signal(false);
  protected readonly backfillDone = signal('');

  protected readonly cashChange = computed(() => {
    const result = this.lastResult();
    if (!result) return '';
    // REMOVED é o caso em que a linha já não existe no payload: o nome dela
    // vem do tipo da operação, que é o que sobrou para consultar.
    const kind =
      result.operation.cashMovement?.kind ??
      (isProvento(result.operation.type) ? 'INCOME' : 'TRANSFER');
    // Só o SUBSTANTIVO, sem artigo: a preposição muda de frase para frase
    // ("a receita vinculada" / "na receita vinculada"), e embutir o artigo no
    // valor produziu "mudaram em a receita vinculada" — visto NA TELA, com o
    // teste passando. As duas palavras são femininas, então a concordância é
    // a mesma nos dois casos.
    const linha = kind === 'INCOME' ? 'receita' : 'transferência';
    return CASH_CHANGE_MESSAGES[result.cashMovementChange](linha);
  });

  /**
   * Ano da operação corrigida, para o link da apuração — o Fiscal entra em
   * modo anual pela PRESENÇA de `year` na query string.
   */
  protected readonly taxYear = computed(() =>
    Number(this.lastResult()?.operation.operationDate.slice(0, 4) ?? 0),
  );

  /**
   * Linhas que ESTA sessão desvinculou do lote de importação.
   *
   * Depois de salvar, `importBatchId` volta nulo e a linha fica
   * indistinguível de uma lançada à mão — mas quem acabou de desvinculá-la
   * precisa ver qual foi, porque desfazer aquela importação não a remove
   * mais.
   */
  protected readonly detached = signal<ReadonlySet<number>>(new Set());

  protected readonly hasFilters = computed(
    () => !!(this.filterAsset() || this.filterCustodian() || this.filterType()),
  );

  /** Nome do ativo filtrado, para o aviso de "mostrando só isto". */
  protected readonly filteredAsset = computed(
    () => this.assets.assets().find((a) => a.id === toId(this.filterAsset()))?.ticker ?? '',
  );

  protected readonly filteredCustodian = computed(
    () =>
      this.custodians.custodians().find((i) => i.id === toId(this.filterCustodian()))?.name ?? '',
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
    this.custodians.custodians().length === 0 ? '/ajustes/corretoras' : '/ajustes/ativos',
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
    const asset = toId(this.filterAsset());
    const custodian = toId(this.filterCustodian());
    if (asset !== null) filters.assetId = asset;
    if (custodian !== null) filters.custodianId = custodian;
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

  protected edit(operation: Operation): void {
    this.editing.set(operation);
  }

  /**
   * Fecha o diálogo, guarda o desfecho e recarrega a lista. A recarga é o que
   * traz a linha corrigida e o `importBatchId` já nulo.
   */
  protected onSaved(result: UpdateOperationResult): void {
    this.editing.set(null);
    this.lastResult.set(result);
    this.backfillDone.set('');
    if (result.detachedFromImportBatch) {
      this.detached.update((ids) => new Set([...ids, result.operation.id]));
    }
    this.toasts.show(`Operação de ${this.tickerOf(result.operation)} corrigida.`, 'positive');
    this.load();
  }

  protected wasDetached(operation: Operation): boolean {
    return this.detached().has(operation.id);
  }

  /**
   * A correção do aviso de série obsoleta. É idempotente e recalcula do
   * ledger — o mesmo botão da série de patrimônio, oferecido aqui porque é
   * aqui que a pessoa acabou de causar a obsolescência.
   */
  protected backfill(): void {
    if (this.backfilling()) return;
    this.backfilling.set(true);
    this.patrimony.backfill().subscribe({
      next: (result) => {
        this.backfilling.set(false);
        this.lastResult.update((current) =>
          current ? { ...current, snapshotStaleWarning: undefined } : current,
        );
        this.backfillDone.set(
          `Série reconstruída: ${result.monthsCaptured} ` +
            `${result.monthsCaptured === 1 ? 'mês gravado' : 'meses gravados'}` +
            (result.monthsRecalculated > 0 ? `, ${result.monthsRecalculated} recalculados.` : '.'),
        );
      },
      error: () => {
        this.backfilling.set(false);
        this.loadError.set('Não foi possível reconstruir a série de patrimônio.');
      },
    });
  }

  protected dismissResult(): void {
    this.lastResult.set(null);
    this.backfillDone.set('');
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
