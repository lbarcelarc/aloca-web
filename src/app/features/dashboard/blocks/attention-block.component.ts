import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AssetClass } from '../../../core/models/portfolio.models';
import { formatMoney } from '../../../shared/format/decimal-format';
import { fullDate, monthLabel } from '../../../shared/format/month';
import { DashboardStore } from '../dashboard.store';
import { ButtonDirective } from '../../../shared/directives/button.directive';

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
  imports: [RouterLink, ButtonDirective],
  templateUrl: './attention-block.component.html',
  styleUrl: './attention-block.component.scss',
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
