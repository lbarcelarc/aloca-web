import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Operation, OperationFilters, OperationType } from '../../../core/models/portfolio.models';
import { formatMoney, formatQuantity } from '../../../shared/format/decimal-format';
import { AssetsService } from '../../../core/services/assets.service';
import { CustodiansService } from '../../../core/services/custodians.service';
import { OperationsService } from '../services/operations.service';
import { OPERATION_TYPE_LABELS, OPERATION_TYPES } from './operation-fields';

/**
 * Ledger de operações. Diferente de `/portfolio/positions`, a API devolve aqui
 * só `assetId`/`custodianId`, então o nome é resolvido no cliente a partir das
 * listas já carregadas.
 */
@Component({
  selector: 'app-operations',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink],
  template: `
    <header class="page-header">
      <h1>Operações</h1>
      <a class="btn" routerLink="/portfolio/operations/new">Registrar operação</a>
    </header>

    <div class="filters">
      <label>
        Ativo
        <select [(ngModel)]="filterAsset" (ngModelChange)="load()">
          <option value="">Todos</option>
          @for (asset of assets.assets(); track asset.id) {
            <option [value]="asset.id">{{ asset.ticker }}</option>
          }
        </select>
      </label>
      <label>
        Custodiante
        <select [(ngModel)]="filterCustodian" (ngModelChange)="load()">
          <option value="">Todos</option>
          @for (custodian of custodians.custodians(); track custodian.id) {
            <option [value]="custodian.id">{{ custodian.name }}</option>
          }
        </select>
      </label>
      <label>
        Tipo
        <select [(ngModel)]="filterType" (ngModelChange)="load()">
          <option value="">Todos</option>
          @for (type of types; track type.value) {
            <option [value]="type.value">{{ type.label }}</option>
          }
        </select>
      </label>
    </div>

    @if (loadError()) {
      <p class="form-error" role="alert">{{ loadError() }}</p>
    }

    @if (loading()) {
      <p class="muted">Carregando operações…</p>
    } @else if (operations().length === 0) {
      <div class="empty-state">
        <h2>Nenhuma operação encontrada</h2>
        <p>
          {{
            hasFilters()
              ? 'Nenhuma operação corresponde aos filtros escolhidos.'
              : 'Registre a primeira compra para começar a formar a carteira.'
          }}
        </p>
        <a class="btn" routerLink="/portfolio/operations/new">Registrar operação</a>
      </div>
    } @else {
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Data</th>
              <th>Tipo</th>
              <th>Ativo</th>
              <th>Custodiante</th>
              <th class="numeric">Quantidade</th>
              <th class="numeric">Preço / valor</th>
              <th class="numeric"></th>
            </tr>
          </thead>
          <tbody>
            @for (operation of operations(); track operation.id) {
              <tr>
                <td>{{ formatDate(operation.operationDate) }}</td>
                <td>
                  <span class="badge">{{ label(operation.type) }}</span>
                </td>
                <td>{{ tickerOf(operation) }}</td>
                <td>{{ custodianOf(operation) }}</td>
                <td class="numeric">{{ quantityOf(operation) }}</td>
                <td class="numeric">{{ valueOf(operation) }}</td>
                <td class="numeric">
                  <button type="button" class="btn link" (click)="remove(operation)">
                    Excluir
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: `
    .filters {
      display: flex;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 1.25rem;
      font-size: 0.875rem;
      color: #4b5563;
    }
    .filters label {
      display: flex;
      align-items: center;
      gap: 0.4rem;
    }
    .filters select {
      padding: 0.4rem 0.5rem;
      border: 1px solid #d1d5db;
      border-radius: 8px;
      background: #fff;
      font-size: 0.875rem;
    }
    a.btn {
      display: inline-block;
      text-decoration: none;
    }
  `,
})
export class OperationsComponent {
  private readonly service = inject(OperationsService);
  protected readonly assets = inject(AssetsService);
  protected readonly custodians = inject(CustodiansService);
  protected readonly types = OPERATION_TYPES;

  protected filterAsset = '';
  protected filterCustodian = '';
  protected filterType = '';

  protected readonly operations = signal<Operation[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');

  protected readonly hasFilters = computed(
    () => !!(this.filterAsset || this.filterCustodian || this.filterType),
  );

  constructor() {
    this.assets.list().subscribe({ error: () => undefined });
    this.custodians.list().subscribe({ error: () => undefined });
    this.load();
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
    if (this.filterAsset) filters.assetId = this.filterAsset;
    if (this.filterCustodian) filters.custodianId = this.filterCustodian;
    if (this.filterType) filters.type = this.filterType as OperationType;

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
      next: () => this.load(),
      error: () => this.loadError.set('Não foi possível excluir a operação.'),
    });
  }
}
