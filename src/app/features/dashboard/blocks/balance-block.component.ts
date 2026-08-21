import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { DashboardStore } from '../dashboard.store';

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
}
