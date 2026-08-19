import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AssetClass } from '../../../core/models/portfolio.models';
import { formatMoney } from '../../../shared/format/decimal-format';
import { fullDate, monthLabel } from '../../../shared/format/month';
import { DashboardStore } from '../dashboard.store';

const CLASS_LABELS: Record<AssetClass, string> = {
  ACAO: 'Ações',
  BDR: 'BDRs',
  CRIPTO: 'Cripto',
  RENDA_FIXA: 'Renda fixa',
};

/** Um item acionável, com o link da tela que resolve. */
interface AttentionItem {
  key: string;
  kind: 'darf' | 'budget' | 'concentration' | 'pending';
  text: string;
  detail: string;
  link: string;
  queryParams?: Record<string, string>;
}

/** Há valor diferente de zero? Teste textual, sem converter dinheiro. */
function hasValue(value: string | null | undefined): boolean {
  return !!value && /[1-9]/.test(value);
}

@Component({
  selector: 'app-attention-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <section class="block">
      <h2>Precisa da sua atenção</h2>

      @if (loading()) {
        <p class="muted">Conferindo…</p>
      } @else if (items().length === 0) {
        <p class="muted nothing">
          Nada pendente agora — sem DARF a pagar, orçamento no limite e nenhuma concentração fora do
          alvo.
        </p>
      } @else {
        <ul>
          @for (item of items(); track item.key) {
            <li [class]="item.kind">
              <span class="text">
                <strong>{{ item.text }}</strong>
                <span class="detail">{{ item.detail }}</span>
              </span>
              <a [routerLink]="item.link" [queryParams]="item.queryParams ?? {}">Ver</a>
            </li>
          }
        </ul>
      }

      @if (partial()) {
        <p class="muted partial">
          Parte das verificações não pôde ser feita agora.
          <button type="button" class="btn link" (click)="retry()">Tentar de novo</button>
        </p>
      }
    </section>
  `,
  styles: `
    .block {
      padding: 1.1rem 1.4rem;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      background: #fff;
    }
    h2 {
      margin: 0 0 0.6rem;
      font-size: 1rem;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.6rem 0.75rem;
      margin-bottom: 0.5rem;
      border-radius: 10px;
      border-left: 3px solid #d1d5db;
      background: #f9fafb;
    }
    li:last-child {
      margin-bottom: 0;
    }
    li.darf {
      border-left-color: #b3261e;
    }
    li.budget {
      border-left-color: #b45309;
    }
    li.concentration {
      border-left-color: #b45309;
    }
    li.pending {
      border-left-color: #1d4ed8;
    }
    .text {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
    }
    .detail {
      color: #4b5563;
      font-size: 0.8125rem;
    }
    li a {
      color: #1d4ed8;
      font-size: 0.875rem;
      white-space: nowrap;
    }
    .nothing,
    .partial {
      margin: 0;
      font-size: 0.875rem;
    }
    .partial {
      margin-top: 0.75rem;
      font-size: 0.8125rem;
    }
  `,
})
export class AttentionBlockComponent {
  private readonly store = inject(DashboardStore);

  protected readonly loading = computed(
    () =>
      this.store.summary().loading ||
      this.store.budgetList().loading ||
      this.store.pending().loading,
  );

  /** Alguma fonte falhou: o bloco mostra o que tem e avisa que está incompleto. */
  protected readonly partial = computed(
    () => this.store.summary().error || this.store.budgetList().error || this.store.pending().error,
  );

  protected readonly items = computed<AttentionItem[]>(() => {
    const items: AttentionItem[] = [];
    const summary = this.store.summary().data?.data;

    // DARF: a apuração do mês anterior é a que vence agora.
    if (summary && hasValue(summary.taxLastMonth.totalTaxDueViaDarf)) {
      items.push({
        key: 'darf',
        kind: 'darf',
        text: `DARF de ${formatMoney(summary.taxLastMonth.totalTaxDueViaDarf)} a pagar`,
        detail: `Apuração de ${monthLabel(summary.taxLastMonth.referenceMonth.slice(0, 7))}, vence em ${fullDate(summary.taxLastMonth.darfDueDate)}.`,
        link: '/tax-report',
        queryParams: { month: summary.taxLastMonth.referenceMonth.slice(0, 7) },
      });
    }

    // Orçamento estourado: comparação entre dois valores que a API devolveu.
    for (const budget of this.store.budgetList().data ?? []) {
      if (Number(budget.spent) > Number(budget.limitAmount)) {
        items.push({
          key: `budget-${budget.id}`,
          kind: 'budget',
          text: `Orçamento de ${budget.category.name} estourado`,
          detail: `${formatMoney(budget.spent)} lançados para um limite de ${formatMoney(budget.limitAmount)}.`,
          link: '/cash-flow/budget',
          queryParams: { month: this.store.month },
        });
      }
    }

    // Concentração é informativa: o texto não sugere venda.
    for (const alert of summary?.rebalance.alerts ?? []) {
      const alvo = alert.assetTicker ?? CLASS_LABELS[alert.assetClass];
      items.push({
        key: `alert-${alert.assetClass}-${alert.assetTicker ?? ''}`,
        kind: 'concentration',
        text: `${alvo} acima da meta de alocação`,
        detail: `${alert.excessPercentage}% acima do alvo. É informativo: o sistema não sugere venda.`,
        link: '/rebalance',
      });
    }

    const pending = this.store.pending().data ?? [];
    if (pending.length > 0) {
      // Contagem e data — nunca a soma dos valores, que não vem pronta da API.
      const nearest = [...pending].sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
      items.push({
        key: 'pending',
        kind: 'pending',
        text: `${pending.length} ${pending.length === 1 ? 'lançamento pendente' : 'lançamentos pendentes'} neste mês`,
        detail: `O mais próximo vence em ${fullDate(nearest.dueDate)}: ${nearest.description}.`,
        link: '/cash-flow',
        queryParams: { month: this.store.month },
      });
    }

    return items;
  });

  protected retry(): void {
    if (this.store.summary().error) this.store.loadSummary();
    if (this.store.budgetList().error) this.store.loadBudgets();
    if (this.store.pending().error) this.store.loadPending();
  }
}
