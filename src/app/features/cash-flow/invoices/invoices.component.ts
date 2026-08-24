import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Account, CardInvoice } from '../../../core/models/account.models';
import { AccountsService } from '../../../core/services/accounts.service';
import { TransactionsService } from '../../../core/services/transactions.service';
import { CardComponent } from '../../../shared/components/card.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state.component';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { BadgeDirective } from '../../../shared/directives/badge.directive';
import { DataTableDirective } from '../../../shared/directives/data-table.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { monthLabel } from '../../../shared/format/month';
import { describeTransactionError } from '../utils/transaction-errors';

/**
 * Faturas do cartão.
 *
 * DUAS COISAS SURPREENDEM, e a tela diz as duas com todas as letras em vez de
 * esconder um número do outro:
 *
 * 1. **As parcelas nascem PAGAS e comprometem o limite inteiro hoje.** Uma
 *    compra de 1.200 em 12x mostra dívida de 1.200 no cartão e 100 na fatura
 *    do mês. Os dois números estão certos: o limite já foi consumido, e a
 *    fatura do mês só cobra a parcela dela.
 * 2. **A fatura é identificada pelo mês de VENCIMENTO.** A convenção vem no
 *    payload (`convention.identifiedBy` / `closingRule` / `isNot`) e é
 *    RENDERIZADA, nunca reescrita aqui — mesma regra do `answers` da série de
 *    patrimônio. "Fatura de outubro" é ambíguo, e inferir errado mostra um mês
 *    de gastos no lugar de outro sem nada acusar.
 *
 * PAGAMENTO NÃO TEM ROTA NOVA: é a transferência de sempre, com o cartão como
 * destino e a competência igual ao mês da fatura. Esse vínculo é convenção de
 * service, não garantia de banco — errar o mês quita a fatura errada em
 * silêncio. Por isso a competência sai DAQUI, da fatura aberta na tela, e
 * nunca de um campo que o usuário digita.
 */
@Component({
  selector: 'app-invoices',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CardComponent,
    EmptyStateComponent,
    ButtonDirective,
    BadgeDirective,
    DataTableDirective,
    MoneyPipe,
    RouterLink,
  ],
  templateUrl: './invoices.component.html',
  styleUrl: './invoices.component.scss',
})
export class InvoicesComponent {
  protected readonly accounts = inject(AccountsService);
  private readonly transactions = inject(TransactionsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly params = toSignal(this.route.queryParamMap);

  protected readonly cardId = computed(() => {
    const asked = this.params()?.get('cartao');
    const cards = this.accounts.cards();
    return cards.some((card) => card.id === asked) ? asked! : (cards[0]?.id ?? '');
  });

  protected readonly card = computed<Account | null>(
    () => this.accounts.cards().find((item) => item.id === this.cardId()) ?? null,
  );

  protected readonly months = signal<string[]>([]);

  /**
   * CORTE NA FAIXA DE MESES, com o resto declarado.
   *
   * `GET /invoices` devolve TODOS os meses com fatura, do mais novo para o mais
   * antigo, e a lista cresce um item por mês para sempre — uma compra em 12x
   * abre doze meses de uma vez. Doze botões cabem; sessenta viram uma parede
   * que empurra a fatura para fora da tela, e o mês que alguém procura é quase
   * sempre um dos recentes.
   *
   * O corte é por janela e nunca silencioso: a tela diz quantos meses ficaram
   * de fora e o botão os traz aos poucos. Nada é filtrado do dado — só do que
   * é desenhado de primeira.
   */
  private readonly PAGE = 12;
  protected readonly shown = signal(this.PAGE);
  protected readonly visibleMonths = computed(() => this.months().slice(0, this.shown()));
  protected readonly olderCount = computed(() => Math.max(0, this.months().length - this.shown()));

  protected readonly invoice = signal<CardInvoice | null>(null);
  protected readonly month = signal('');
  protected readonly loading = signal(false);
  protected readonly loadError = signal('');
  protected readonly paying = signal(false);
  protected readonly payError = signal('');
  protected readonly paid = signal('');

  /** Conta de caixa para pagar a fatura; cartão não paga cartão. */
  protected readonly payFrom = signal('');

  constructor() {
    this.accounts.ensureLoaded();
    effect(() => {
      const card = this.cardId();
      if (card) this.loadMonths(card);
    });
  }

  private loadMonths(cardId: string): void {
    this.loading.set(true);
    this.loadError.set('');
    // Trocar de cartão recomeça a janela: o histórico é outro.
    this.shown.set(this.PAGE);
    this.accounts.invoiceMonths(cardId).subscribe({
      next: (months) => {
        this.months.set(months);
        const first = months[0]?.slice(0, 7) ?? '';
        this.month.set(first);
        if (first) this.loadInvoice(first);
        else this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível carregar as faturas.');
      },
    });
  }

  protected loadInvoice(month: string): void {
    const card = this.cardId();
    if (!card || !month) return;
    this.month.set(month);
    this.loading.set(true);
    this.loadError.set('');
    this.paid.set('');
    this.accounts.invoice(card, month).subscribe({
      next: (invoice) => {
        this.invoice.set(invoice);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível carregar esta fatura.');
      },
    });
  }

  protected pickCard(cardId: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { cartao: cardId },
      queryParamsHandling: 'merge',
    });
  }

  protected readonly label = (month: string) => monthLabel(month.slice(0, 7));

  protected showOlder(): void {
    this.shown.update((count) => count + this.PAGE);
  }

  /**
   * Fatura sem nada a pagar: zerada, ou NEGATIVA por estorno maior que as
   * compras do mês. Medido em 24/08/2026 — um estorno de 100,00 numa fatura de
   * 100,00 devolve `remaining: "-10.00"` quando há outros créditos, e o
   * pagamento perde o sentido: é crédito a favor, não dívida.
   *
   * Sem esta guarda a tela mandaria uma transferência de valor negativo para o
   * cartão. Comparar o sinal da string não é converter valor: nada é exibido a
   * partir daqui, e é a mesma leitura que `signed-value.component` já faz.
   */
  protected readonly nothingToPay = computed(() => {
    const value = this.invoice()?.remaining?.trim() ?? '';
    return value === '' || value.startsWith('-') || /^0+([.,]0+)?$/.test(value);
  });

  /**
   * Paga a fatura aberta na tela.
   *
   * A COMPETÊNCIA VEM DA FATURA, nunca de um campo: ela é o vínculo entre o
   * pagamento e a fatura, e é convenção de service — o banco não garante nada.
   * Um mês errado quitaria outra fatura sem erro nenhum aparecer.
   */
  protected pay(): void {
    const invoice = this.invoice();
    const from = this.payFrom();
    if (!invoice || !from || this.paying() || this.nothingToPay()) return;

    this.paying.set(true);
    this.payError.set('');
    this.transactions
      .transfer({
        fromAccountId: from,
        toAccountId: invoice.accountId,
        amount: invoice.remaining,
        description: `Pagamento da fatura de ${this.label(invoice.referenceMonth)}`,
        competenceDate: invoice.referenceMonth,
        dueDate: invoice.dueDate,
      })
      .subscribe({
        next: () => {
          this.paying.set(false);
          this.paid.set(
            'Pagamento lançado como transferência PENDENTE. Marque como paga em Lançamentos quando o dinheiro sair da conta.',
          );
          this.loadInvoice(this.month());
          this.accounts.list().subscribe({ error: () => undefined });
        },
        error: (error: unknown) => {
          this.paying.set(false);
          this.payError.set(
            describeTransactionError(error, 'Não foi possível lançar o pagamento.'),
          );
        },
      });
  }
}
