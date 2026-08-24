import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { DashboardStore } from '../dashboard.store';
import { AccountsService } from '../../../core/services/accounts.service';
import { CardInvoice } from '../../../core/models/account.models';
import { currentInvoiceMonth } from '../../../shared/format/invoice-month';
import { fullDate } from '../../../shared/format/month';

/**
 * Saldo em conta — quanto existe de dinheiro disponível agora.
 *
 * FICA SEPARADO DO PATRIMÔNIO, e os dois números nunca se somam. Caixa e
 * posição investida respondem perguntas diferentes: um é o que dá para gastar
 * hoje, o outro é o que está aplicado. Um total único esconderia as duas
 * respostas atrás de uma terceira que ninguém pergunta.
 *
 * O saldo vem de `GET /accounts/summary`, que soma apenas as contas ATIVAS —
 * arquivada é conta que o dono declarou fora de uso, e mantê-la no total faria
 * "quanto eu tenho agora" incluir dinheiro que a pessoa já não considera caixa.
 *
 * PENDENTE não entra: dinheiro que ainda não se moveu não está na conta. É a
 * mesma régua do bloco do mês, que separa pendente de pago.
 */
@Component({
  selector: 'app-balance-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe, ButtonDirective, RouterLink],
  templateUrl: './balance-block.component.html',
  styleUrl: './balance-block.component.scss',
})
export class BalanceBlockComponent {
  protected readonly store = inject(DashboardStore);
  protected readonly state = this.store.balance;

  private readonly accounts = inject(AccountsService);

  /**
   * A FATURA CORRENTE DE CADA CARTÃO — o número que se paga agora.
   *
   * Antes a Início mostrava a dívida total, que inclui todas as parcelas
   * futuras: numa compra em 12x ela é doze vezes o que vence este mês, e
   * quem abre o app para saber "quanto vou pagar" via o número errado para
   * essa pergunta. A dívida continua dita logo abaixo, em uma linha — ela
   * responde outra pergunta, e esconder uma da outra é o que faz o app
   * parecer que errou a conta.
   *
   * UMA LINHA POR CARTÃO, sem somar. Somar valores seria cálculo financeiro
   * no front, que este projeto não faz: o front apresenta o que a API
   * devolve.
   */
  protected readonly invoices = signal<CardInvoice[]>([]);
  protected readonly invoicesLoading = signal(false);

  constructor() {
    this.accounts.ensureLoaded();
    effect(() => {
      const cards = this.accounts.cards();
      if (cards.length === 0) {
        this.invoices.set([]);
        return;
      }
      this.invoicesLoading.set(true);
      const found: CardInvoice[] = [];
      let pending = cards.length;
      for (const card of cards) {
        const month = currentInvoiceMonth(card.dueDay ?? 1);
        this.accounts.invoice(card.id, month).subscribe({
          next: (invoice) => found.push(invoice),
          // Uma fatura que não carrega não pode derrubar o bloco de saldo: a
          // dívida e o total em conta seguem valendo.
          error: () => undefined,
          complete: () => {
            if (--pending === 0) {
              this.invoices.set(found);
              this.invoicesLoading.set(false);
            }
          },
        });
      }
    });
  }

  protected readonly date = (value: string) => fullDate(value);
}
