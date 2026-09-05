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
import { Account, CardInvoice, CardInvoiceItem } from '../../../core/models/account.models';
import { AccountsService } from '../../../core/services/accounts.service';
import { TransactionsService } from '../../../core/services/transactions.service';
import { LimitBarComponent } from '../../../shared/components/limit-bar.component';
import { ContainmentRuleComponent } from './containment-rule.component';
import { CardComponent } from '../../../shared/components/card.component';
import { IconTileComponent } from '../../../shared/components/icon-tile.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state.component';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { BadgeDirective } from '../../../shared/directives/badge.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { fullDate, monthLabel, shortDate, shortMonthLabel } from '../../../shared/format/month';
import {
  absDecimalText,
  compareDecimalText,
  formatMoney,
} from '../../../shared/format/decimal-format';
import { describeTransactionError } from '../utils/transaction-errors';
import { requireId, toId } from '../../../shared/format/id';
import { MoneyComponent } from '../../../shared/components/money.component';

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
    MoneyComponent,
    CardComponent,
    EmptyStateComponent,
    ButtonDirective,
    BadgeDirective,
    MoneyPipe,
    RouterLink,
    IconTileComponent,
    LimitBarComponent,
    ContainmentRuleComponent,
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

  /**
   * Cartão pedido por `?cartao=<id>`, ou o primeiro da lista.
   *
   * `toId` converte o texto da query string. Sem isso, `card.id === asked`
   * compara `42` com `"42"`, o cartão pedido nunca é encontrado e a tela
   * mostra silenciosamente o PRIMEIRO cartão — com a fatura de outro cartão
   * debaixo do link que a pessoa clicou.
   */
  protected readonly cardId = computed<number | null>(() => {
    const asked = toId(this.params()?.get('cartao'));
    const cards = this.accounts.cards();
    return cards.some((card) => card.id === asked) ? asked : (cards[0]?.id ?? null);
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
  /**
   * A FATURA CORRENTE É O PRIMEIRO CHIP.
   *
   * `GET /invoices` devolve do mais novo para o mais antigo, e o mais novo é a
   * última parcela de qualquer parcelamento em aberto — então a tela abria em
   * "Setembro" com "Outubro" à esquerda dele. Ler da esquerda para a direita
   * dava um mês que não era o selecionado, toda visita.
   *
   * A ordem passa a ser: a corrente primeiro (a mesma que `currentMonth`
   * escolhe para abrir), e o resto atrás, do mais novo para o mais antigo.
   */
  protected readonly orderedMonths = computed(() => {
    const months = this.months();
    // `currentMonth` devolve `YYYY-MM` e a lista vem `YYYY-MM-01`: comparar
    // cru não casa nunca e duplicaria o chip corrente.
    const current = this.currentMonth(months);
    if (!current) return months;
    const found = months.find((item) => item.slice(0, 7) === current);
    if (!found) return months;
    return [found, ...months.filter((item) => item !== found)];
  });

  protected readonly visibleMonths = computed(() => this.orderedMonths().slice(0, this.shown()));

  /**
   * QUANTO EXIBIR DE CADA FIGURA DA FATURA.
   *
   * Eram cinco números e quatro deles repetiam o mesmo valor numa fatura sem
   * estorno e sem pagamento parcial — medido na produção em 25/08/2026:
   * R$ 705,00 aparecia cinco vezes na tela. Repetição obriga a conferir se são
   * o mesmo número.
   *
   * A regra é: cada figura aparece quando ACRESCENTA. "Falta pagar" é a
   * resposta da pergunta que traz alguém aqui e fica sempre; as outras entram
   * quando divergem dela ou quando deixam de ser zero — e aí carregam
   * informação que nada mais na tela dá.
   */
  private readonly naoZero = (value: string) => compareDecimalText(value, '0') !== 0;

  protected readonly showRefunds = computed(() => {
    const data = this.invoice();
    return !!data && this.naoZero(data.refunds);
  });

  protected readonly showPaid = computed(() => {
    const data = this.invoice();
    return !!data && this.naoZero(data.paid);
  });

  /** Compras só acrescenta quando difere do que falta pagar. */
  protected readonly showPurchases = computed(() => {
    const data = this.invoice();
    return !!data && compareDecimalText(data.purchases, data.remaining) !== 0;
  });

  /** Total só acrescenta quando há estorno: sem estorno ele É o de compras. */
  protected readonly showTotal = computed(() => {
    const data = this.invoice();
    if (!data) return false;
    return this.naoZero(data.refunds) && compareDecimalText(data.total, data.remaining) !== 0;
  });
  protected readonly olderCount = computed(() => Math.max(0, this.months().length - this.shown()));

  protected readonly invoice = signal<CardInvoice | null>(null);
  protected readonly month = signal('');
  protected readonly loading = signal(false);
  protected readonly loadError = signal('');
  protected readonly paying = signal(false);
  protected readonly payError = signal('');
  protected readonly paid = signal('');

  /**
   * Conta de caixa para pagar a fatura; cartão não paga cartão.
   *
   * Guarda TEXTO porque vem de um `<select>`; vira número no envio.
   */
  protected readonly payFrom = signal('');

  constructor() {
    this.accounts.ensureLoaded();
    effect(() => {
      const card = this.cardId();
      if (card) this.loadMonths(card);
    });
  }

  private loadMonths(cardId: number): void {
    this.loading.set(true);
    this.loadError.set('');
    // Trocar de cartão recomeça a janela: o histórico é outro.
    this.shown.set(this.PAGE);
    this.accounts.invoiceMonths(cardId).subscribe({
      next: (months) => {
        this.months.set(months);
        const first = this.currentMonth(months);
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

  /**
   * QUAL FATURA ABRIR — e não é a primeira da lista.
   *
   * `GET /invoices` devolve os meses do mais novo para o mais antigo, e o mais
   * novo é a ÚLTIMA PARCELA de qualquer parcelamento em aberto: com uma compra
   * em 12x, a tela abria em julho do ano seguinte. Quem entra em "Faturas"
   * quer a fatura que vai pagar agora, e o defeito piorava justamente com o
   * parcelamento longo, que é quando o cartão mais precisa ser acompanhado.
   *
   * A escolha é a fatura mais antiga que ainda não venceu — a corrente. Se
   * todas já venceram (histórico só de passado), fica a mais recente, que é o
   * fim natural da lista.
   */
  private currentMonth(months: string[]): string {
    if (months.length === 0) return '';
    const today = todayIso();
    // A lista vem do mais novo para o mais antigo: o último que ainda não
    // venceu é o primeiro a vencer daqui para a frente.
    const upcoming = months.filter((month) => this.dueOf(month) >= today);
    const chosen = upcoming.length > 0 ? upcoming[upcoming.length - 1] : months[0];
    return chosen.slice(0, 7);
  }

  /**
   * Vencimento aproximado do mês de referência, montado com o `dueDay` do
   * cartão. É aproximação de propósito: a data exata vem no payload de CADA
   * fatura, e buscar todas só para escolher qual abrir seria uma requisição
   * por mês de histórico.
   */
  private dueOf(referenceMonth: string): string {
    const day = this.card()?.dueDay ?? 1;
    return `${referenceMonth.slice(0, 7)}-${String(day).padStart(2, '0')}`;
  }

  /** Data da API (`YYYY-MM-DD`) no formato que o resto do app usa. */
  protected readonly date = (value: string) => fullDate(value);

  /**
   * A dívida do cartão em POSITIVO, como na Início e em Ajustes › Contas.
   *
   * O corte de sinal virou `absDecimalText`, compartilhado, quando a terceira
   * tela precisou dele: Ajustes › Contas imprimia o `currentBalance` cru sob o
   * cabeçalho "Dívida" e era a única das três que ainda mostrava o número
   * negativo.
   */
  protected readonly debt = (value: string) => absDecimalText(value);

  /**
   * DÍVIDA CONTRA A FATURA ABERTA, COMPARADAS DE VERDADE.
   *
   * "Por isso este número é menor que a dívida" era afirmação escrita, e saía
   * falsa em dois casos: quando não há parcela de mês seguinte em aberto (são
   * iguais) e quando compras anteriores ao `initialDate` do cartão ficam fora
   * da dívida e dentro da fatura, que agrupa por competência e não tem esse
   * corte — medido na produção em 25/08/2026.
   *
   * Devolve o lado da FATURA: 1 se a fatura é maior que a dívida.
   */
  protected readonly invoiceVsDebt = computed<-1 | 0 | 1 | null>(() => {
    const current = this.card();
    const data = this.invoice();
    if (!current || !data) return null;
    return compareDecimalText(data.total, this.debt(current.currentBalance));
  });

  /**
   * `keepNotice` existe porque o aviso de pagamento MORRIA no recarregamento
   * que ele mesmo dispara.
   *
   * `pay()` gravava a confirmação e, na linha seguinte, chamava `loadInvoice`,
   * que zera `paid` no topo. A mensagem era escrita e apagada no mesmo tick —
   * medido na produção em 30/08/2026: a tela ficava idêntica depois de pagar,
   * e foi isso que me fez clicar de novo. Trocar de mês continua limpando o
   * aviso (ele é de outra fatura); o recarregamento do próprio pagamento, não.
   */
  protected loadInvoice(month: string, keepNotice = false): void {
    const card = this.cardId();
    if (!card || !month) return;
    this.month.set(month);
    this.loading.set(true);
    this.loadError.set('');
    if (!keepNotice) {
      this.paid.set('');
      this.payError.set('');
    }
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

  /**
   * A SEGUNDA LINHA DA COMPRA: "31 ago · Transporte · parcela 3/6".
   *
   * Ela substitui três colunas da tabela que estava aqui. ⚠️ **O SEPARADOR NÃO
   * PODE APARECER DENTRO DO ITEM** — é a regra que as passadas deixaram: com
   * as partes interpoladas soltas no template, uma categoria nula deixaria
   * "31 ago ·  · parcela 3/6" e quem lê contaria três partes onde há duas.
   * Por isso a junção acontece aqui, sobre o que existe.
   *
   * `purchaseDate` PODE SER NULO, e o nulo não vira traço: a linha simplesmente
   * começa pela categoria. Um traço afirmaria que há uma data e ela está
   * faltando.
   */
  protected compra(item: CardInvoiceItem): string {
    const partes = [
      item.purchaseDate ? shortDate(item.purchaseDate) : '',
      item.categoryName ?? '',
      item.installmentTotal > 1 ? `parcela ${item.installmentNumber}/${item.installmentTotal}` : '',
    ];
    return partes.filter((parte) => parte.length > 0).join(' · ');
  }

  protected readonly label = (month: string) => monthLabel(month.slice(0, 7));
  /** O rótulo curto da régua de pílulas — ver `shortMonthLabel`. */
  protected readonly labelCurto = (month: string) => shortMonthLabel(month.slice(0, 7));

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
   * Fatura com CRÉDITO a favor — estorno maior que as compras do mês.
   *
   * Separado de `nothingToPay()` porque os dois estados eram tratados como um
   * só, e a explicação do total negativo aparecia também na fatura que acabou
   * de ser paga: uma garantia real, renderizada onde não há o que garantir.
   * Quitada, `remaining` é zero; em crédito, é negativo.
   */
  protected readonly isCredit = computed(() =>
    (this.invoice()?.remaining?.trim() ?? '').startsWith('-'),
  );

  /**
   * PAGAMENTOS JÁ LANÇADOS NESTA TELA, por chave de fatura+valor.
   *
   * `paying()` só cobre o clique CONCORRENTE — enquanto a requisição está no
   * ar. O que aconteceu na produção em 30/08/2026 foi outra coisa: o primeiro
   * pagamento COMPLETOU, a fatura recarregou com os mesmos números (porque a
   * transferência nascia pendente e a fatura só conta as pagas), e o botão
   * voltou a ficar disponível sobre uma tela idêntica à de antes. Três cliques
   * sequenciais, três transferências, nenhuma delas concorrente.
   *
   * A chave inclui o `remaining`: se uma compra nova entrar na fatura, o valor
   * a pagar muda, a chave muda, e um segundo pagamento — legítimo — passa. O
   * que não passa é o mesmo pagamento duas vezes.
   *
   * A reserva é feita ANTES da ida ao servidor e desfeita se a criação falhar:
   * bloquear cedo custa um clique perdido num erro, e bloquear tarde custa uma
   * linha duplicada no extrato de quem paga.
   */
  private readonly settled = signal<ReadonlySet<string>>(new Set());

  private payKey(invoice: CardInvoice): string {
    return `${invoice.accountId}:${invoice.referenceMonth}:${invoice.remaining}`;
  }

  protected readonly alreadySettled = computed(() => {
    const invoice = this.invoice();
    return !!invoice && this.settled().has(this.payKey(invoice));
  });

  /**
   * Paga a fatura aberta na tela.
   *
   * A COMPETÊNCIA VEM DA FATURA, nunca de um campo: ela é o vínculo entre o
   * pagamento e a fatura, e é convenção de service — o banco não garante nada.
   * Um mês errado quitaria outra fatura sem erro nenhum aparecer.
   *
   * O PAGAMENTO NASCE PAGO, EM UMA CHAMADA SÓ.
   *
   * Eram duas — criar e `PATCH /:id/pay` — porque a criação recusava
   * `paidAt`. Entre elas havia uma janela real: a transferência existia e
   * não estava paga, a fatura seguia "aberta", e a tela precisava dizer
   * isso sem convidar a clicar de novo. A API passou a aceitar `paidAt` na
   * criação em 30/08/2026, e a janela deixou de existir em vez de ser
   * declarada.
   *
   * Por que PAGO e não uma confirmação em dois passos: a fatura só conta
   * transferência PAGA. Com o pagamento pendente, `paid` fica em 0,00,
   * `remaining` não se move, o distintivo continua "Aberta" e o saldo não
   * cai — a tela inteira contradiz a ação que acabou de ser executada, e não
   * existe no payload nenhum estado de "pago, aguardando confirmação" para
   * renderizar. Somado a isso, o app já trata como pago o que foi registrado
   * como acontecido: a compra no cartão nasce PAID, uma parcela por linha.
   */
  protected pay(): void {
    const invoice = this.invoice();
    const from = this.payFrom();
    if (!invoice || !from) return;
    if (this.paying() || this.nothingToPay() || this.alreadySettled()) return;

    const key = this.payKey(invoice);
    this.settled.update((keys) => new Set(keys).add(key));
    this.paying.set(true);
    this.payError.set('');
    this.paid.set('');

    this.transactions
      .transfer({
        fromAccountId: requireId(from),
        toAccountId: invoice.accountId,
        amount: invoice.remaining,
        description: `Pagamento da fatura de ${this.label(invoice.referenceMonth)}`,
        competenceDate: invoice.referenceMonth,
        dueDate: invoice.dueDate,
        // O pagamento é AGORA: é este clique que diz que o dinheiro saiu.
        paidAt: new Date().toISOString(),
      })
      .subscribe({
        next: () => {
          this.paying.set(false);
          this.paid.set(
            `Fatura de ${this.label(invoice.referenceMonth)} paga: ${formatMoney(invoice.remaining)} saíram de ${this.accountName(from)}.`,
          );
          // A dívida do cartão vem da lista de contas, e ela é recarregada
          // pelo `refreshOnWriteInterceptor` — não é papel desta tela lembrar.
          this.loadInvoice(this.month(), true);
        },
        error: (error: unknown) => {
          this.paying.set(false);
          // Nada foi criado: a chave volta a ficar livre, senão um 500 de rede
          // trancaria a fatura até recarregar a página.
          this.settled.update((keys) => {
            const next = new Set(keys);
            next.delete(key);
            return next;
          });
          this.payError.set(
            describeTransactionError(error, 'Não foi possível lançar o pagamento.'),
          );
        },
      });
  }

  private accountName(id: string): string {
    const account = this.accounts.cash().find((item) => item.id === toId(id));
    return account?.name ?? 'sua conta';
  }
}

/** Hoje em `YYYY-MM-DD`, para decidir qual fatura está corrente. */
function todayIso(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}
