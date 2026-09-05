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
import { CardInvoice } from '../../../core/models/account.models';
import { currentInvoiceMonth } from '../../../shared/format/invoice-month';
import { fullDate } from '../../../shared/format/month';
import { CardComponent } from '../../../shared/components/card.component';
import { IconComponent } from '../../../shared/components/icon.component';
import { IconTileComponent } from '../../../shared/components/icon-tile.component';
import { LimitBarComponent } from '../../../shared/components/limit-bar.component';

/**
 * A FATURA COMO CARD PRÓPRIO — saiu de dentro do bloco de saldo.
 *
 * Ela morava na mesma superfície do "Em conta", e o protótipo a desenha
 * separada. A separação também é conceitual e já estava registrada: uma coisa
 * é o que se TEM, outra é o que se DEVE, e `GET /accounts/summary` mantém
 * `totalBalance` e `creditCardDebt` em campos separados justamente por isso.
 *
 * ⚠️ **O CARD FOI REDUZIDO AO DO PROTÓTIPO (04/09/2026), e três coisas saíram
 * daqui: a dívida total, a comparação dívida × fatura e a convenção da fatura.**
 *
 * A nota anterior deste docblock dizia "nada de prosa saiu na mudança" — isso
 * valia para a rodada em que o card nasceu, e deixou de valer. O que sustenta
 * a saída é que as três continuam VIVAS em `/lancamentos/faturas`, com a
 * mesma redação e as mesmas guardas: a dívida no posto de fechamento, o
 * `invoiceVsDebt` com os três casos, o `disregardedBeforeInitialDate` com a
 * data de entrada do cartão, o `identifiedBy` renderizado como veio e a barra
 * de limite COMPLETA. A divisa do cabeçalho leva exatamente para lá.
 *
 * ⚠️ **A DÍVIDA SAIU INTEIRA, e não podia sair pela metade.** O par
 * fatura + dívida é o que evita "parece erro de conta"; o que faz parecer erro
 * é os dois números aparecerem juntos SEM a explicação da diferença. Manter a
 * dívida aqui e cortar só o `@switch` produziria exatamente esse estado.
 *
 * A Início passa a dar o INDICADOR — quanto é a fatura, quanto do limite já
 * foi —, e a tela de Faturas dá a conta.
 */
@Component({
  selector: 'app-invoice-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MoneyPipe,
    RouterLink,
    CardComponent,
    IconComponent,
    IconTileComponent,
    LimitBarComponent,
  ],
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

  protected readonly soleCardLimit = computed(() => {
    const cards = this.accounts.cards();
    return cards.length === 1 ? (cards[0].limit ?? null) : null;
  });

  /**
   * A SEGUNDA LINHA DO CABEÇALHO — "Nubank · vence em 10/09/2026".
   *
   * É o que tira o número do vácuo: "R$ 1.284,90" contra "R$ 1.284,90 ·
   * Nubank · vence 10 set". Com UM cartão ela nomeia o cartão e a data, e o
   * carimbo do valor deixa de repeti-los; com mais de um não há o que nomear
   * aqui — cada fatura tem o carimbo dela, e a linha diz só quantos são.
   *
   * Fica vazia enquanto a fatura não chegou: escrever "vence em —" seria
   * afirmar uma data que ainda não se tem.
   */
  protected readonly sub = computed(() => {
    const cartoes = this.state().data?.creditCardCount ?? 0;
    if (cartoes !== 1) return cartoes > 1 ? `${cartoes} cartões` : '';
    const fatura = this.invoices()[0];
    return fatura ? `${fatura.accountName} · vence em ${fullDate(fatura.dueDate)}` : '';
  });

  /**
   * ⚠️ **"ABERTA" NÃO É DECORAÇÃO DO TÍTULO — é o estado da fatura.**
   *
   * O cabeçalho dizia "Fatura aberta" FIXO, inclusive depois do fechamento:
   * o protótipo escreve essa palavra porque a maquete dele tem uma fatura
   * aberta, e portá-la literalmente transformou uma amostra em afirmação
   * permanente. `closed` vem no payload e é ele quem decide.
   *
   * Com mais de um cartão não há um estado só para anunciar — o título fica no
   * plural e cada fatura se nomeia no corpo.
   */
  protected readonly headline = computed(() => {
    const cartoes = this.state().data?.creditCardCount ?? 0;
    if (cartoes > 1) return 'Faturas';
    const fatura = this.invoices()[0];
    if (!fatura) return 'Fatura';
    return fatura.closed ? 'Fatura fechada' : 'Fatura aberta';
  });

  protected readonly date = (value: string) => fullDate(value);
}
