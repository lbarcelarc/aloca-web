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
import { DashboardStore } from '../dashboard.store';
import { AccountsService } from '../../../core/services/accounts.service';
import { LimitBarComponent } from '../../../shared/components/limit-bar.component';
import { CardInvoice } from '../../../core/models/account.models';
import { currentInvoiceMonth } from '../../../shared/format/invoice-month';
import { fullDate } from '../../../shared/format/month';
import { absDecimalText, compareDecimalText } from '../../../shared/format/decimal-format';
import { CardComponent } from '../../../shared/components/card.component';
import { IconTileComponent } from '../../../shared/components/icon-tile.component';

/**
 * A FATURA COMO CARD PRÓPRIO — saiu de dentro do bloco de saldo.
 *
 * Ela morava na mesma superfície do "Em conta", e o protótipo a desenha
 * separada. A separação também é conceitual e já estava registrada: uma coisa
 * é o que se TEM, outra é o que se DEVE, e `GET /accounts/summary` mantém
 * `totalBalance` e `creditCardDebt` em campos separados justamente por isso.
 *
 * ⚠️ **NADA DE PROSA SAIU NA MUDANÇA.** A comparação dívida × fatura com os
 * três casos do `@switch`, a frase do que a dívida não contou e a convenção da
 * fatura vieram inteiras. O `@switch` em especial: a frase "por isso é maior
 * que a fatura" era escrita direto e saía FALSA nos casos de igualdade e de
 * compra anterior à entrada do cartão — por isso a comparação é conferida
 * (`debtVsInvoice`), nunca afirmada.
 */
@Component({
  selector: 'app-invoice-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe, RouterLink, CardComponent, IconTileComponent, LimitBarComponent],
  templateUrl: './invoice-block.component.html',
  styleUrl: './invoice-block.component.scss',
})
export class InvoiceBlockComponent {
  protected readonly store = inject(DashboardStore);
  protected readonly state = this.store.balance;
  private readonly accounts = inject(AccountsService);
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
          // Uma fatura que não carrega não derruba o card: a dívida segue
          // valendo, e ela vem do consolidado, não daqui.
          next: (invoice) => found.push(invoice),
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

  /** Só com UM cartão a comparação tem sentido: com dois, a dívida é a soma. */
  protected readonly debtVsInvoice = computed<-1 | 0 | 1 | null>(() => {
    const balance = this.state().data;
    const invoices = this.invoices();
    if (!balance || balance.creditCardCount !== 1 || invoices.length !== 1) return null;
    return compareDecimalText(balance.creditCardDebt, invoices[0].total);
  });

  protected readonly soleCardDisregarded = computed(() => {
    const cards = this.accounts.cards();
    if (cards.length !== 1) return null;
    const disregarded = cards[0].disregardedBeforeInitialDate;
    if (disregarded.count === 0) return null;
    // A DATA VAI JUNTO, e não o nome do campo que a produz: "data de saldo
    // inicial do cartão" é vocabulário de cadastro, e quem lê a Início nunca
    // viu esse campo.
    return { ...disregarded, initialDate: cards[0].initialDate };
  });

  /**
   * A BARRA DE LIMITE, e ela só aparece com UM cartão.
   *
   * Com dois, um "limite total" somaria denominadores de cartões diferentes —
   * e se um deles não tiver limite cadastrado, a soma seria um denominador
   * falso, com o numerador contando os dois. A Início é a tela do número
   * único; a de Faturas mostra a barra de cada cartão separada.
   *
   * `null` quando não é um cartão só, quando o cartão não tem limite
   * cadastrado, ou quando a API é anterior a este campo — e `null` significa
   * NÃO DESENHAR, nunca desenhar vazio.
   */
  protected readonly soleCardLimit = computed(() => {
    const cards = this.accounts.cards();
    return cards.length === 1 ? (cards[0].limit ?? null) : null;
  });

  protected readonly abs = (value: string) => absDecimalText(value);
  protected readonly date = (value: string) => fullDate(value);
}
