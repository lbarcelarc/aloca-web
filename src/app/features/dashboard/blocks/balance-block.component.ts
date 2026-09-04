import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { DashboardStore } from '../dashboard.store';
import { AccountsService } from '../../../core/services/accounts.service';
import { CardInvoice } from '../../../core/models/account.models';
import { currentInvoiceMonth } from '../../../shared/format/invoice-month';
import { fullDate } from '../../../shared/format/month';
import { absDecimalText, compareDecimalText } from '../../../shared/format/decimal-format';
import { MoneyComponent } from '../../../shared/components/money.component';
import { CardComponent } from '../../../shared/components/card.component';
import { IconTileComponent } from '../../../shared/components/icon-tile.component';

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
  imports: [
    MoneyComponent,
    MoneyPipe,
    ButtonDirective,
    RouterLink,
    CardComponent,
    IconTileComponent,
  ],
  templateUrl: './balance-block.component.html',
  styleUrl: './balance-block.component.scss',
})
export class BalanceBlockComponent {
  protected readonly store = inject(DashboardStore);

  /**
   * As contas que compõem o total, sem os cartões.
   *
   * `accounts.cash()` já filtra por tipo E por arquivada, que é exatamente o
   * conjunto que `GET /accounts/summary` soma — então a lista e o total falam
   * do mesmo dinheiro. Se divergissem, a lista seria pior que a ausência dela.
   */
  protected readonly contasDeCaixa = computed(() => this.accounts.cash());
  protected readonly state = this.store.balance;

  private readonly accounts = inject(AccountsService);

  /** Cores determinísticas para as contas de caixa, consistentes com a paleta do redesign. */
  private static readonly ACCOUNT_DOT_COLORS = [
    '#e0a94f', // amber
    '#5888e7', // blue
    '#5b8def', // light blue
    '#828ea9', // slate
    '#2fa36b', // green
    '#6366f1', // indigo
  ];

  protected accountColor(conta: { id: number; type?: string }): string {
    const palette = BalanceBlockComponent.ACCOUNT_DOT_COLORS;
    const index = Math.abs(conta.id) % palette.length;
    return palette[index];
  }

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

  /**
   * DÍVIDA CONTRA FATURA, COMPARADAS DE VERDADE.
   *
   * A linha afirmava que a dívida é "maior que a fatura", sempre. É a leitura
   * certa do caso comum — um 12x compromete o limite inteiro hoje e a fatura
   * cobra uma parcela — mas ela era escrita, não conferida, e havia dois casos
   * em que saía falsa:
   *
   * - **Igual**, num cartão sem parcela de mês seguinte em aberto. Nenhuma das
   *   duas frases cobria esse caso.
   * - **Menor**, quando compras anteriores ao `initialDate` do cartão ficam
   *   fora da dívida e dentro da fatura, que não tem esse corte. Medido na
   *   produção em 25/08/2026: dívida R$ 0,00 ao lado de fatura R$ 455,00, com
   *   o texto dizendo que a primeira era a maior.
   *
   * SÓ COMPARA COM UM CARTÃO. Com dois ou mais, o outro lado seria a soma das
   * faturas — e somar dinheiro no front é o cálculo financeiro que este
   * projeto não faz. Sem o par, a frase não afirma comparação nenhuma.
   */

  /**
   * O desconsiderado do ÚNICO cartão — a explicação do caso "menor".
   *
   * Vem de `GET /accounts`, que este bloco já carrega para saber as faturas;
   * o consolidado de `/accounts/summary` não traz o campo. Sem cartão único
   * não há o que atribuir, e a tela prefere não dar razão a não inventar uma.
   */

  /** O desconsiderado vem negativo; aqui ele é uma quantia, não um saldo. */
  protected readonly abs = (value: string) => absDecimalText(value);

  protected readonly date = (value: string) => fullDate(value);
}
