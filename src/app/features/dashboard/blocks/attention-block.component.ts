import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatMoney } from '../../../shared/format/decimal-format';
import { fullDate, monthLabel } from '../../../shared/format/month';
import { DashboardStore } from '../dashboard.store';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { CardComponent } from '../../../shared/components/card.component';
import { IconComponent } from '../../../shared/components/icon.component';
import { IconTileComponent } from '../../../shared/components/icon-tile.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';

/** Um item acionável, com o link da tela que resolve. */
interface AttentionItem {
  key: string;
  kind: 'darf' | 'budget' | 'pending';
  text: string;
  detail: string;
  link: string;
  queryParams?: Record<string, string>;
  /**
   * O VALOR EM JOGO, quando existe — a coluna da direita do protótipo.
   *
   * ⚠️ **NEM TODO ITEM TEM UM, E ISSO NÃO É LACUNA A PREENCHER.**
   *
   *   - **DARF** tem: é o que se paga, e a API devolve o número pronto.
   *   - **Orçamento** NÃO tem: o número em jogo ali é o ESTOURO, e estouro é
   *     `gasto − limite` — aritmética de dinheiro, que este front não faz.
   *     Pôr o gasto no lugar dele daria um número que não é o do item, ao
   *     lado de um detalhe que já mostra os dois.
   *   - **Pendentes** NÃO tem: seria a soma dos lançamentos em aberto, e a
   *     API não devolve esse agregado. Somar as linhas no cliente é
   *     exatamente o que o endpoint de resumo existe para evitar.
   *
   * A coluna some na linha que não tem valor, em vez de mostrar traço: um
   * traço afirmaria que há um número e ele está faltando.
   */
  amount?: string;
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
  imports: [
    RouterLink,
    ButtonDirective,
    CardComponent,
    IconComponent,
    IconTileComponent,
    MoneyPipe,
  ],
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
        // O VALOR SAIU DO TEXTO e foi para a coluna da direita, onde ele
        // alinha com os outros da lista. Dito nos dois lugares, seria o mesmo
        // número duas vezes na mesma linha.
        text: 'DARF a pagar',
        amount: tax.totalTaxDueViaDarf,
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

  /**
   * A SEGUNDA LINHA DO CABEÇALHO — "2 itens abertos".
   *
   * Vazia quando não há item: o único caso em que o cartão renderiza sem
   * nenhum é o de TODAS as fontes terem falhado, e ali dizer "0 itens
   * abertos" afirmaria justamente o que não se sabe.
   */
  protected readonly sub = computed(() => {
    const n = this.items().length;
    if (n === 0) return '';
    return n === 1 ? '1 item aberto' : `${n} itens abertos`;
  });

  protected retry(): void {
    if (this.store.summary().error) this.store.loadSummary();
    if (this.store.budgetList().error) this.store.loadBudgets();
    if (this.store.pending().error) this.store.loadPending();
  }
}
