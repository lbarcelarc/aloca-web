import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { monthLabel } from '../../../shared/format/month';
import { DashboardStore } from '../dashboard.store';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { SignedValueComponent } from '../../../shared/components/signed-value.component';
import { AccountsService } from '../../../core/services/accounts.service';
import { CardComponent } from '../../../shared/components/card.component';

import { IconTileComponent } from '../../../shared/components/icon-tile.component';
import { IconComponent } from '../../../shared/components/icon.component';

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
  imports: [
    RouterLink,
    ButtonDirective,
    SignedValueComponent,
    MoneyPipe,
    CardComponent,
    IconTileComponent,
    IconComponent,
  ],
  templateUrl: './month-block.component.html',
  styleUrl: './month-block.component.scss',
})
export class MonthBlockComponent {
  protected readonly store = inject(DashboardStore);

  protected readonly state = this.store.monthSummary;
  protected readonly label = computed(() => monthLabel(this.store.month).toLowerCase());
  /** Nome do mês isolado (ex: "Agosto"), conforme exibido no cabeçalho do protótipo */
  protected readonly monthName = computed(() => {
    const full = monthLabel(this.store.month);
    const index = full.indexOf(' de ');
    return index > 0 ? full.slice(0, index) : full;
  });

  /** Identifica se houve despesa para exibir o traço (−) antes do valor */
  protected readonly hasExpense = computed(() => {
    const total = this.state().data?.expense.total;
    return !!total && /[1-9]/.test(total);
  });

  /** Identifica se o saldo é negativo para rotular como Faltando ou Sobrando */
  protected readonly isNegative = computed(() => {
    const total = this.state().data?.balance.total;
    return !!total && total.trim().startsWith('-');
  });

  /** Nada lançado no mês: nem receita, nem despesa, nem cancelado. */
  protected readonly empty = computed(() => {
    const data = this.state().data;
    if (!data) return false;
    const counts = [data.income.count, data.expense.count];
    return counts.every((count) => count.pending + count.paid + count.canceled === 0);
  });

  /** Há valor pendente a destacar? Teste textual, sem converter dinheiro. */
  /**
   * Transferências do mês, ou `null` quando não houve nenhuma.
   *
   * Elas vêm num bloco PRÓPRIO do resumo, fora de `balance`, porque não somam
   * nem subtraem do resultado — o dinheiro não entrou nem saiu do conjunto de
   * contas. A linha só aparece quando existe transferência: sem isso seria
   * ruído permanente para quem nunca transfere.
   */
  protected readonly transfers = computed(() => {
    const moved = this.state().data?.transfers;
    if (!moved) return null;
    return moved.count.pending + moved.count.paid > 0 ? moved : null;
  });

  /**
   * TEM CARTÃO? — e por isso "nada lançado" pode ser falso.
   *
   * O resumo do mês vem por COMPETÊNCIA, e no cartão competência é o mês da
   * FATURA. Com fechamento dia 4, tudo comprado entre 05/08 e 04/09 tem
   * competência setembro: quem gastou R$ 535 em agosto abria a Início e lia
   * "Nada lançado em agosto de 2026". Verdadeiro no vocabulário do app e
   * falso para quem leu.
   *
   * Só a EXISTÊNCIA do cartão é consultada — nenhuma chamada nova. O valor da
   * fatura já está no bloco de saldo, logo acima, e repeti-lo aqui poria o
   * mesmo número duas vezes na mesma tela.
   */
  private readonly accounts = inject(AccountsService);
  protected readonly hasCard = computed(() => this.accounts.cards().length > 0);

  constructor() {
    this.accounts.ensureLoaded();
  }

  protected readonly hasPending = computed(() => {
    const data = this.state().data;
    return !!data && (/[1-9]/.test(data.income.pending) || /[1-9]/.test(data.expense.pending));
  });

  /**
   * "Cancelados ficam de fora" é garantia REAL — sem ela, quem cancelou um
   * lançamento procuraria o valor dele no total e não acharia. Mas ela era
   * dita a todo mundo, e a esmagadora maioria nunca cancelou nada: para essas
   * pessoas a frase não qualifica número nenhum, só ensina um estado do
   * modelo. A contagem já vem no resumo, então a condição é dado, não palpite.
   */
  protected readonly hasCanceled = computed(() => {
    const data = this.state().data;
    return !!data && data.income.count.canceled + data.expense.count.canceled > 0;
  });
}
