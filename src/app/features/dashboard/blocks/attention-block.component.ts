import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatMoney } from '../../../shared/format/decimal-format';
import { fullDate, monthLabel } from '../../../shared/format/month';
import { DashboardStore } from '../dashboard.store';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { CardComponent } from '../../../shared/components/card.component';

/** Um item acionável, com o link da tela que resolve. */
interface AttentionItem {
  key: string;
  kind: 'darf' | 'budget' | 'pending';
  text: string;
  detail: string;
  link: string;
  queryParams?: Record<string, string>;
}

/** Há valor diferente de zero? Teste textual, sem converter dinheiro. */
function hasValue(value: string | null | undefined): boolean {
  return !!value && /[1-9]/.test(value);
}

/**
 * O que pede ação hoje: DARF a pagar, orçamento estourado e lançamentos
 * pendentes. Cada item leva à tela que resolve.
 *
 * ALERTA DE CONCENTRAÇÃO SAIU DAQUI, e a ausência é deliberada. Ele vinha em
 * `rebalance.alerts` do `GET /ai-insights/summary`, e era
 * `percentualAtual − targetPercentage`: definido EM RELAÇÃO A UMA META de
 * alocação. O módulo de rebalanceamento foi removido do produto e não há mais
 * metas — não sobrou o que comparar. Não é regressão a consertar: reconstruir
 * o alerta pediria uma regra SEM alvo ("classe acima de X% do patrimônio"), e
 * escolher esse X é decisão de produto, ainda não tomada.
 */
@Component({
  selector: 'app-attention-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ButtonDirective, CardComponent],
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

    // DARF: a apuração do mês anterior é a que vence agora. `taxLastMonth`
    // vem null quando a apuração falhou na API — sem item, e sem quebrar o
    // bloco: as outras verificações não dependem do fiscal.
    const tax = this.store.summary().data?.taxLastMonth;
    if (tax && hasValue(tax.totalTaxDueViaDarf)) {
      items.push({
        key: 'darf',
        kind: 'darf',
        text: `DARF de ${formatMoney(tax.totalTaxDueViaDarf)} a pagar`,
        detail: `Apuração de ${monthLabel(tax.referenceMonth.slice(0, 7))}, vence em ${fullDate(tax.darfDueDate)}.`,
        link: '/fiscal',
        queryParams: { month: tax.referenceMonth.slice(0, 7) },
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
          link: '/lancamentos/orcamento',
          queryParams: { month: this.store.month },
        });
      }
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
        link: '/lancamentos',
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
