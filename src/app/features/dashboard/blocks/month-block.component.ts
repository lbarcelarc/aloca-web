import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { monthLabel } from '../../../shared/format/month';
import { DashboardStore } from '../dashboard.store';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { SignedValueComponent } from '../../../shared/components/signed-value.component';

/**
 * Receitas, despesas e saldo do mês.
 *
 * Existe porque a API passou a agregar (`GET /transactions/summary`): até
 * então o dashboard só podia CONTAR lançamentos pendentes, já que somar
 * dinheiro no front é proibido. Todos os números aqui vêm prontos do banco —
 * nenhuma conta acontece nesta tela, nem a subtração do saldo.
 *
 * `total` é pendente + pago, e o cancelado fica fora: é a definição da API, e
 * a tela diz isso em vez de deixar o número inexplicado.
 */
@Component({
  selector: 'app-month-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ButtonDirective, SignedValueComponent],
  templateUrl: './month-block.component.html',
  styleUrl: './month-block.component.scss',
})
export class MonthBlockComponent {
  protected readonly store = inject(DashboardStore);

  protected readonly state = this.store.monthSummary;
  protected readonly label = computed(() => monthLabel(this.store.month).toLowerCase());

  /** Nada lançado no mês: nem receita, nem despesa, nem cancelado. */
  protected readonly empty = computed(() => {
    const data = this.state().data;
    if (!data) return false;
    const counts = [data.income.count, data.expense.count];
    return counts.every((count) => count.pending + count.paid + count.canceled === 0);
  });

  /** Há valor pendente a destacar? Teste textual, sem converter dinheiro. */
  protected readonly hasPending = computed(() => {
    const data = this.state().data;
    return !!data && (/[1-9]/.test(data.income.pending) || /[1-9]/.test(data.expense.pending));
  });
}
