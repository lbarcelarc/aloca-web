import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Transaction, TransactionStatus } from '../../../core/models/cash-flow.models';
import { ModalComponent } from '../../../shared/components/modal.component';
import { MonthPickerComponent } from '../../../shared/components/month-picker.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { CategoriesService } from '../../../core/services/categories.service';
import { categoryColor } from '../../../shared/format/category-color';
import { AccountsService } from '../../../core/services/accounts.service';
import { QuickAddState } from '../../../state/quick-add.state';
import { TransactionsService, seriesRootId } from '../../../core/services/transactions.service';
import {
  fullDate,
  monthLabel,
  safeMonth,
  shiftMonth,
  shortDate,
} from '../../../shared/format/month';
import { describeTransactionError } from '../utils/transaction-errors';
import { TransferFormComponent } from '../transfers/transfer-form.component';
import { TransactionFormComponent, TransactionFormMode } from './transaction-form.component';
import { SummaryStripComponent } from './summary-strip.component';
import { CardComponent } from '../../../shared/components/card.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state.component';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { BadgeDirective } from '../../../shared/directives/badge.directive';
import { SignedValueComponent } from '../../../shared/components/signed-value.component';
import { DataTableDirective } from '../../../shared/directives/data-table.directive';
import { toId } from '../../../shared/format/id';
import { sumCents } from '../../../shared/format/sum-cents';
import { IconComponent } from '../../../shared/components/icon.component';

const STATUS_LABEL: Record<TransactionStatus, string> = {
  PENDING: 'Pendente',
  PAID: 'Paga',
  CANCELED: 'Cancelada',
};

/**
 * Ação que muda estado e pede confirmação.
 *
 * `unpay` está aqui, junto de cancelar e excluir, porque também move dinheiro
 * no saldo — desfazer um pagamento tira o valor do saldo da conta. A diferença
 * é que ela é reversível (basta pagar de novo), então o botão não é vermelho.
 */
interface Confirmation {
  action: 'cancel' | 'delete' | 'unpay';
  transaction: Transaction;
}

@Component({
  selector: 'app-transactions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MonthPickerComponent,
    ModalComponent,
    MoneyPipe,
    TransactionFormComponent,
    SummaryStripComponent,
    CardComponent,
    EmptyStateComponent,
    ButtonDirective,
    BadgeDirective,
    IconComponent,
    SignedValueComponent,
    TransferFormComponent,
    RouterLink,
  ],
  templateUrl: './transactions.component.html',
  styleUrl: './transactions.component.scss',
})
export class TransactionsComponent {
  private readonly service = inject(TransactionsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly categories = inject(CategoriesService);

  /**
   * Cor da categoria da linha, resolvida pelo `categoryId`.
   *
   * A lista mostra `categoryNameSnapshot` — o nome CONGELADO no lançamento —,
   * mas a cor sai da categoria atual, pelo id. São coisas diferentes de
   * propósito: renomear a categoria não reescreve o passado, enquanto a cor é
   * só um apoio visual e deve acompanhar o cadastro de hoje. Sem categoria
   * (transferência) não há ponto.
   */
  protected corDaCategoria(categoryId: number | null): string | null {
    if (!categoryId) return null;
    const found = this.categories.categories().find((category) => category.id === categoryId);
    return found ? categoryColor(found) : null;
  }
  /**
   * A lista de contas decide o estado vazio: sem conta ativa, lançar é
   * impossível, e o botão levaria a um formulário que a API recusaria.
   */
  protected readonly accounts = inject(AccountsService);

  private readonly params = toSignal(this.route.queryParamMap);
  protected readonly month = computed(() => safeMonth(this.params()?.get('month')));
  protected readonly label = computed(() => monthLabel(this.month()));
  /**
   * Recorte por categoria, vindo da URL. É o que permite ir do limite
   * estourado no orçamento direto para os lançamentos que o estouraram.
   */
  /**
   * Recorte por categoria, vindo da QUERY STRING — que é texto sempre, mesmo
   * com id numérico na URL. Sem `toId`, o `===` lá embaixo compara `"42"` com
   * `42` e nunca casa: a lista renderiza e o nome do recorte fica vazio, sem
   * erro nenhum aparecer.
   */
  protected readonly categoryId = computed(() => toId(this.params()?.get('categoryId')));
  /**
   * Recorte por conta, também vindo da URL — é o que faltava para responder
   * "o que passou nesta conta", já que o saldo por conta existe desde a
   * rodada de contas e os lançamentos dela nunca tiveram recorte.
   */
  protected readonly accountId = computed(() => toId(this.params()?.get('accountId')));

  /**
   * OS CHIPS DE FILTRO, e três deles vão para o SERVIDOR.
   *
   * `type` e `status` já existiam em `TransactionFilters` e nunca tinham
   * consumidor — Despesas, Receitas e Pendentes são exatamente eles.
   *
   * ⚠️ **"CARTÃO" É O ÚNICO FILTRADO NO CLIENTE, e isso exigiu conferir a
   * forma da resposta.** A API recorta por `accountId`, que é UMA conta; com
   * dois cartões, "compras em qualquer cartão" não é expressável lá. Filtrar no
   * cliente só é honesto porque `GET /transactions` devolve `Transaction[]`
   * INTEIRO, sem paginação — conferido no serviço. Numa resposta paginada isto
   * filtraria a PÁGINA e diria que filtrou o mês, que é a classe de defeito
   * que esta base mais recusa.
   *
   * O chip some quando não há cartão: filtro que nunca casa com nada ensina a
   * ignorar a régua.
   */
  protected readonly filtro = computed(() => this.params()?.get('filtro') ?? 'tudo');

  private readonly idsDeCartao = computed(
    () => new Set(this.accounts.cards().map((conta) => conta.id)),
  );

  protected readonly filtros = computed(() => {
    const base = [
      { chave: 'tudo', nome: 'Tudo' },
      { chave: 'despesas', nome: 'Despesas' },
      { chave: 'receitas', nome: 'Receitas' },
    ];
    if (this.accounts.cards().length > 0) base.push({ chave: 'cartao', nome: 'Cartão' });
    base.push({ chave: 'pendentes', nome: 'Pendentes' });
    return base;
  });

  protected pickFiltro(chave: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { filtro: chave === 'tudo' ? null : chave },
      queryParamsHandling: 'merge',
    });
  }

  /**
   * A SIGLA DA LINHA, derivada da CATEGORIA — como no protótipo ("ME" para
   * Mercado). Em transferência não há categoria, e a sigla vira a do destino
   * conceitual: "TR". Nunca é a inicial da DESCRIÇÃO, que mudaria de linha
   * para linha do mesmo tipo e viraria ruído.
   */
  protected readonly sigla = (item: Transaction): string => {
    if (item.type === 'TRANSFER') return 'TR';
    /*
     * ⚠️ AS INICIAIS SAEM DE PALAVRAS, não dos dois primeiros caracteres.
     *
     * A primeira versão limpava com `\p{L}` e cortava dois — e "13º e férias"
     * saiu **"ºE"** na tela, porque `º` (indicador ordinal masculino) É letra
     * em Unicode. Achado na passada com dado real de 02/09/2026, com a
     * categoria semeada pela própria API.
     *
     * Agora: pega a inicial das duas primeiras palavras que COMEÇAM com letra
     * de verdade. Uma palavra só devolve as duas primeiras letras dela.
     */
    const palavras = (item.categoryNameSnapshot ?? '').split(/[\s·/-]+/).filter(
      (palavra) =>
        /^[\p{Alphabetic}]/u.test(palavra) &&
        !/^[º°ª]/.test(palavra) &&
        // Descarta conjunção e preposição de uma letra: "Impostos e taxas"
        // dava "IE" e agora dá "IT"; "13º e férias" dava "EF" e dá "FE".
        palavra.length > 1,
    );
    if (palavras.length === 0) return '—';
    if (palavras.length === 1) return palavras[0].slice(0, 2).toUpperCase();
    return (palavras[0][0] + palavras[1][0]).toUpperCase();
  };
  protected readonly accountName = computed(
    () => this.accounts.accounts().find((item) => item.id === this.accountId())?.name ?? '',
  );
  protected readonly categoryName = computed(
    () =>
      this.categories.categories().find((category) => category.id === this.categoryId())?.name ??
      '',
  );

  protected readonly items = signal<Transaction[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly actionError = signal('');
  protected readonly busy = signal(false);

  /**
   * `?novo=1` abre o formulário direto — é como o botão flutuante do mobile
   * entrega quem tocou em "novo lançamento", sem obrigar a pessoa a achar o
   * botão na tela. Mesmo contrato do `?novo=1` da renda fixa.
   */
  private readonly openByLink = computed(() => this.params()?.get('novo') === '1');

  /**
   * `?transferir=1` abre a transferência direto — é como a recusa de arquivar
   * conta com saldo entrega quem clicou em "transferir o saldo", sem obrigar a
   * pessoa a achar o botão na tela.
   */
  private readonly transferByLink = computed(() => this.params()?.get('transferir') === '1');

  protected readonly formMode = signal<TransactionFormMode | null>(null);
  protected readonly editing = signal<Transaction | null>(null);
  protected readonly confirming = signal<Confirmation | null>(null);

  protected readonly transferring = signal(false);
  protected readonly seriesOf = signal<Transaction | null>(null);
  protected readonly series = signal<Transaction[]>([]);
  protected readonly seriesLoading = signal(false);
  protected readonly seriesError = signal('');
  /** O total do plano só existe na primeira parcela (contrato da API). */
  protected readonly planAmount = computed(
    () =>
      this.series().find((parcel) => parcel.installmentPlanAmount)?.installmentPlanAmount ?? null,
  );

  protected readonly statusLabel = (status: TransactionStatus) => STATUS_LABEL[status];
  protected readonly due = (item: Transaction) => shortDate(item.dueDate);

  /**
   * "Corrente → Reserva", resolvido pelo cadastro de contas.
   *
   * A transação carrega só os ids: ao contrário da categoria, a conta não tem
   * snapshot de nome, porque conta com lançamento nunca é excluída — o nome
   * está sempre alcançável.
   *
   * UM DOS LADOS PODE SER NULO, e aí o nulo NÃO é dado faltando: é o
   * investimento, que não é conta nenhuma. Numa compra sai da conta e vai
   * para o ativo; numa venda vem do ativo e entra na conta. Escrever "—" ali
   * pareceria defeito.
   */
  protected transferRoute(item: Transaction): string {
    const name = (id: number | null) =>
      id === null
        ? 'Investimento'
        : (this.accounts.accounts().find((account) => account.id === id)?.name ?? 'conta removida');
    return `${name(item.accountId)} → ${name(item.destinationAccountId)}`;
  }

  /**
   * Linha que pertence a uma operação de investimento.
   *
   * Ela é imutável aqui: editar, desfazer pagamento e excluir respondem 409
   * apontando a operação. A tela não oferece nenhum desses caminhos — mesmo
   * princípio de não oferecer "Editar" numa transferência.
   */
  protected fromOperation(item: Transaction): boolean {
    return item.operationId !== null;
  }
  protected readonly paidOn = (item: Transaction) => fullDate(item.paidAt ?? '');

  constructor() {
    // Trocar de mês ou de recorte pela URL (setas, seletor, voltar do
    // navegador, link de outra tela) recarrega.
    // `filtro()` é lido aqui de propósito: os chips de tipo e de situação
    // recarregam do servidor. "Cartão" não precisaria, mas ler todos mantém
    // uma regra só — e recarregar de graça é barato perto de duas regras.
    effect(() => {
      this.filtro();
      this.load(this.month(), this.categoryId(), this.accountId());
    });
    // Quem chegou pelo botão flutuante já entra com o formulário aberto.
    effect(() => {
      if (this.openByLink()) this.formMode.set('create');
    });
    effect(() => {
      if (this.transferByLink()) this.transferring.set(true);
    });
    this.categories.ensureLoaded();
    this.accounts.ensureLoaded();

    /**
     * UM BOTÃO PRIMÁRIO POR VEZ, e o botão flutuante é o que cede.
     *
     * Enquanto há lista, o flutuante É a forma móvel de "Novo lançamento" —
     * o do cabeçalho fica escondido abaixo de 900px por CSS. Quando a lista
     * está vazia, quem carrega a ação é o estado vazio, no meio da tela e com
     * a explicação junto; aí o flutuante vira a segunda cópia da mesma ação,
     * flutuando por cima do cartão que contém a primeira.
     *
     * O estado vazio ganha porque o flutuante é um ícone sem rótulo: numa
     * tela sem nenhum dado, ele não diz o que faz.
     */
    effect(() => {
      if (this.mostraEstadoVazio()) this.quickAdd.suppress();
      else this.quickAdd.release();
    });
    // Sair da tela devolve o botão ao resto do app — sem isto ele sumiria da
    // Início também.
    inject(DestroyRef).onDestroy(() => this.quickAdd.release());
  }

  private readonly quickAdd = inject(QuickAddState);

  /**
   * As mesmas condições dos `@else if` do template, na ordem deles: em
   * qualquer uma a tela mostra um `app-empty-state` com ação própria.
   */
  private readonly mostraEstadoVazio = computed(
    () =>
      (this.accounts.ready() && this.accounts.active().length === 0) || this.items().length === 0,
  );

  protected clearCategory(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { categoryId: null },
      queryParamsHandling: 'merge',
    });
  }

  private load(
    month: string,
    categoryId: number | null = null,
    accountId: number | null = null,
  ): void {
    this.loading.set(true);
    this.loadError.set('');
    const chip = this.filtro();
    this.service
      .list({
        month,
        ...(categoryId !== null ? { categoryId } : {}),
        ...(accountId !== null ? { accountId } : {}),
        ...(chip === 'despesas' ? { type: 'EXPENSE' as const } : {}),
        ...(chip === 'receitas' ? { type: 'INCOME' as const } : {}),
        ...(chip === 'pendentes' ? { status: 'PENDING' as const } : {}),
      })
      .subscribe({
        next: (transactions) => {
          this.items.set(transactions);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.loadError.set('Não foi possível carregar os lançamentos deste mês.');
        },
      });
  }

  private reload(): void {
    this.load(this.month(), this.categoryId(), this.accountId());
  }

  /**
   * O NOME DA CONTA DA LINHA, para a segunda linha da descrição.
   *
   * ⚠️ `accountId` NULO NÃO É DADO FALTANDO — é o lado de fora do caixa: numa
   * venda o dinheiro vem do investimento, que não é conta nenhuma. A tela
   * escreve "Investimento", nunca um traço, que pareceria defeito.
   */
  protected nomeDaConta(item: Transaction): string {
    if (item.accountId === null) return 'Investimento';
    return this.accounts.accounts().find((account) => account.id === item.accountId)?.name ?? '';
  }

  /**
   * A SEGUNDA LINHA DA LINHA: "Mercado · Conta Inter · 1/2".
   *
   * ⚠️ O SEPARADOR NÃO PODE APARECER DENTRO DO ITEM — é a regra que as
   * passadas deixaram: um rótulo com "·" interno faz quem lê contar quatro
   * partes onde há três. Por isso as partes são filtradas e juntadas aqui, e
   * não interpoladas soltas no template com separadores fixos, que deixariam
   * "· · Conta" quando a categoria fosse nula.
   *
   * Transferência não tem categoria (o campo é nulo por contrato) e leva a
   * rota no lugar dela.
   */
  protected metaDaLinha(item: Transaction): string {
    const partes =
      item.type === 'TRANSFER'
        ? [this.transferRoute(item)]
        : [item.categoryNameSnapshot ?? '', this.nomeDaConta(item)];
    if (item.installmentTotal > 1) {
      partes.push(`${item.installmentNumber}/${item.installmentTotal}`);
    }
    return partes.filter((parte) => parte.length > 0).join(' · ');
  }

  /**
   * A SITUAÇÃO, na voz do protótipo: "pago", "na fatura", "pendente".
   *
   * ⚠️ "NA FATURA" NÃO É UM STATUS DA API, e não podia virar um. Compra no
   * cartão nasce PAID (a API responde o array inteiro assim), e escrever
   * "pago" ali seria falso para quem ainda vai pagar a fatura — o dinheiro não
   * saiu da conta, saiu do limite. Quem distingue é o TIPO DA CONTA, que é
   * dado que a tela já tem; nenhuma regra de fechamento é recalculada aqui.
   */
  protected situacao(item: Transaction): string {
    if (item.status === 'PAID' && item.accountId !== null && this.idsDeCartao().has(item.accountId))
      return 'na fatura';
    return { PENDING: 'pendente', PAID: 'pago', CANCELED: 'cancelado' }[item.status];
  }

  /**
   * ---- O LEDGER AGRUPADO POR DIA ----
   *
   * ⚠️ **O AGRUPAMENTO É POR VENCIMENTO, E A TELA DIZ ISSO.** O protótipo
   * desenha "Hoje · 31 ago" sem qualificar, porque na maquete só existe conta
   * de caixa. Aqui não: `GET /transactions` recorta por COMPETÊNCIA, e a data
   * da COMPRA não é recortável pela API — uma compra em 24x gera 24
   * competências com o mesmo `paidAt`, e o `CLAUDE.md` registra por que
   * qualquer varredura de meses vizinhos falharia em silêncio.
   *
   * O que existe e é honesto é o `dueDate`, que a coluna "Venc." já mostrava.
   * Agrupar por ele é possível hoje e não inventa regra nenhuma — o preço é
   * que o cabeçalho do grupo precisa NOMEAR o eixo, senão "31 ago" prometeria
   * o dia da compra num regime em que ele não é isso.
   *
   * O TOTAL DO DIA É SOMA DE CENTAVOS INTEIROS (`sumCents`), pela regra do
   * projeto: dinheiro não passa por `number` do JS. E ele soma só o que ENTRA
   * no resultado — transferência fica de fora, pela mesma razão que a mantém
   * fora do gasto do mês e do relatório por categoria: é o mesmo dinheiro
   * mudando de lugar. Cancelado também sai: é ruído, não movimento.
   */
  protected readonly grupos = computed(() => {
    const porDia = new Map<string, Transaction[]>();
    for (const item of this.visiveis()) {
      const dia = item.dueDate.slice(0, 10);
      const atual = porDia.get(dia);
      if (atual) atual.push(item);
      else porDia.set(dia, [item]);
    }
    return [...porDia.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([dia, itens]) => {
        const total = sumCents(
          itens
            .filter((item) => item.type !== 'TRANSFER' && item.status !== 'CANCELED')
            .map((item) => (item.type === 'EXPENSE' ? `-${item.amount}` : item.amount)),
        );
        /*
         * ⚠️ **O SINAL É PARTIDO DA STRING, e o valor exibido é o ABSOLUTO.**
         *
         * Medido na tela: com o total indo direto para o `money`, o cabeçalho
         * do dia escrevia "-R$ 214,80" — hífen colado — a poucos pixels de
         * "− R$ 186,40" na linha logo abaixo, que sai do `app-signed-value`
         * com o sinal de menos tipográfico e espaço. Duas grafias do mesmo
         * sinal na mesma tela, e a de cima era a errada.
         *
         * Não é `app-signed-value` porque este total NÃO leva cor semântica:
         * ele é o rótulo do grupo, e pintar cada cabeçalho de verde ou
         * vermelho poria semântica em cima do que é só uma soma de contexto —
         * o protótipo o desenha em cinza pela mesma razão.
         *
         * Partir texto, e não converter: dinheiro não passa por `number`.
         */
        const negativo = total.startsWith('-');
        return {
          dia,
          rotulo: this.rotuloDoDia(dia),
          itens,
          total,
          sinal: negativo ? '−' : '+',
          absoluto: negativo ? total.slice(1) : total,
        };
      });
  });

  /**
   * "Hoje", "Ontem" ou "31 ago" — a cadência do protótipo.
   *
   * ⚠️ A COMPARAÇÃO É TEXTUAL sobre `YYYY-MM-DD`, e não por `Date`: a data da
   * API não tem fuso, e reinterpretá-la como instante desloca o dia inteiro em
   * UTC-3 — é a mesma classe de defeito que fixou o relógio da suíte ao
   * MEIO-DIA e que `shortDate` já evita partindo a string.
   */
  private rotuloDoDia(dia: string): string {
    const agora = new Date();
    const local = (delta: number) => {
      const d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + delta);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    if (dia === local(0)) return 'Hoje';
    if (dia === local(-1)) return 'Ontem';
    return '';
  }

  protected readonly diaCurto = (dia: string) => {
    const [, mes, d] = dia.split('-');
    const nome = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' })
      .format(new Date(Date.UTC(2000, Number(mes) - 1, 1)))
      .replace('.', '');
    return `${Number(d)} ${nome}`;
  };

  /**
   * A LINHA INTEIRA LEVA AO DETALHE, e é lá que moram as ações.
   *
   * ⚠️ **A DIVISA DO PROTÓTIPO PROMETE ISSO.** As quatro ações da linha
   * (pagar, editar, cancelar, excluir) viviam numa sexta coluna da tabela; na
   * lista de duas alturas não há onde pô-las sem devolver a tabela por dentro.
   * O detalhe é o que a divisa já anunciava — e ele ganha espaço para dizer o
   * que a linha resume: conta, categoria, parcela e o estado de quem é
   * imutável por vir de uma operação.
   */
  protected readonly detailOf = signal<Transaction | null>(null);

  /**
   * O DETALHE SEGUE A LISTA depois de uma escrita.
   *
   * Sem isto, pagar pelo detalhe deixava na tela o lançamento de ANTES da
   * escrita — "Pendente" ao lado de um botão "Pagar" que já não faz nada —,
   * porque `items()` é substituído por instâncias novas na recarga e o signal
   * guardava a antiga. É o mesmo defeito de fonte de verdade duplicada, em
   * miniatura: quem manda é a lista.
   */
  private readonly sincronizaDetalhe = effect(() => {
    const aberto = this.detailOf();
    if (!aberto) return;
    const atual = this.items().find((item) => item.id === aberto.id) ?? null;
    if (atual !== aberto) this.detailOf.set(atual);
  });

  /**
   * O RECORTE DE "CARTÃO" MORA AQUI, depois da resposta. Os outros três já
   * vieram recortados do servidor — ver `filtro` e `load`.
   */
  protected readonly visiveis = computed(() => {
    if (this.filtro() !== 'cartao') return this.items();
    const cartoes = this.idsDeCartao();
    return this.items().filter((item) => item.accountId !== null && cartoes.has(item.accountId));
  });

  /** Vem do `<select>`, então é TEXTO — a URL guarda o texto e `toId` converte na leitura. */
  protected pickAccount(accountId: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { accountId: accountId || null },
      queryParamsHandling: 'merge',
    });
  }

  protected pickCategory(categoryId: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { categoryId: categoryId || null },
      queryParamsHandling: 'merge',
    });
  }

  protected step(delta: number): void {
    this.goTo(shiftMonth(this.month(), delta));
  }

  protected pick(month: string): void {
    this.goTo(month);
  }

  private goTo(month: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { month },
      queryParamsHandling: 'merge',
    });
  }

  protected openCreate(): void {
    this.editing.set(null);
    this.formMode.set('create');
  }

  protected openEdit(item: Transaction): void {
    this.editing.set(item);
    this.formMode.set('edit');
  }

  protected openSeriesEdit(item: Transaction): void {
    this.editing.set(item);
    this.formMode.set('series');
  }

  protected closeForm(): void {
    this.formMode.set(null);
    this.editing.set(null);
    // O parâmetro sai da URL ao fechar: deixá-lo lá faria o formulário voltar
    // sozinho no F5, e o endereço passaria a mentir sobre o estado da tela.
    if (this.openByLink()) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { novo: null },
        queryParamsHandling: 'merge',
      });
    }
  }

  /**
   * ONDE A LINHA CAIU, dito com o `competenceDate` que a API DEVOLVEU.
   *
   * No cartão a fatura de destino sai da regra de fechamento, e ela pode não
   * ser o mês que está na tela: com fechamento dia 4, uma compra em 25/08 cai
   * na fatura de setembro. Antes disto, salvar em agosto não mostrava nada e
   * a linha parecia ter sumido.
   *
   * A tela RENDERIZA o mês que veio na resposta — não recalcula a regra. É a
   * mesma disciplina do `answers` da série e da convenção da fatura: quando a
   * API sabe a resposta, o front exibe a dela.
   */
  protected onSaved(rows: Transaction[]): void {
    this.closeForm();
    this.actionError.set('');
    this.landedElsewhere.set(monthsOutsideCurrent(rows, this.month()));
    this.reload();
  }

  /**
   * Meses de competência das linhas recém-gravadas que NÃO são o mês da tela.
   * Vazio quando tudo caiu aqui — e aí não há nada a dizer.
   */
  protected readonly landedElsewhere = signal<string[]>([]);

  /** O mês da tela, também minúsculo, pelo mesmo motivo. */
  protected readonly labelLower = computed(() => monthLabel(this.month()).toLowerCase());

  /** Mês por extenso em MINÚSCULA: estes rótulos aparecem no meio da frase. */
  protected readonly landedLabel = (month: string) => monthLabel(month).toLowerCase();

  protected goToLanded(month: string): void {
    this.landedElsewhere.set([]);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { month },
      queryParamsHandling: 'merge',
    });
  }

  protected dismissLanded(): void {
    this.landedElsewhere.set([]);
  }

  protected pay(item: Transaction): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.actionError.set('');
    this.service.markPaid(item.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.actionError.set(
          describeTransactionError(
            error,
            'Não foi possível marcar o lançamento como pago.',
            'estado',
          ),
        );
      },
    });
  }

  /**
   * Abre a transferência para edição. Formulário próprio, e não o de
   * lançamento: aquele exige categoria, que a API recusa em transferência.
   */
  protected readonly editingTransfer = signal<Transaction | null>(null);

  protected openTransferEdit(item: Transaction): void {
    this.editingTransfer.set(item);
    this.transferring.set(true);
  }

  protected onTransferred(): void {
    this.closeTransfer();
    this.actionError.set('');
    // A transferência muda o saldo das DUAS contas, e a lista em memória é
    // recarregada pelo `refreshOnWriteInterceptor`: aqui só resta recarregar
    // o que é desta tela.
    this.reload();
  }

  /** Fechar limpa o parâmetro: senão o F5 reabriria e a URL mentiria. */
  protected closeTransfer(): void {
    this.transferring.set(false);
    this.editingTransfer.set(null);
    if (this.transferByLink()) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { transferir: null },
        queryParamsHandling: 'merge',
      });
    }
  }

  protected confirm(target: Confirmation): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.actionError.set('');
    const request =
      target.action === 'delete'
        ? this.service.remove(target.transaction.id)
        : target.action === 'unpay'
          ? this.service.unpay(target.transaction.id)
          : this.service.cancel(target.transaction.id);

    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.confirming.set(null);
        this.reload();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.confirming.set(null);
        this.actionError.set(
          describeTransactionError(
            error,
            target.action === 'unpay'
              ? 'Não foi possível desfazer o pagamento.'
              : target.action === 'delete'
                ? 'Não foi possível excluir o lançamento.'
                : 'Não foi possível cancelar o lançamento.',
            'estado',
          ),
        );
      },
    });
  }

  /**
   * A lista do mês nunca repete uma série — cada parcela cai no seu mês de
   * competência. Ver a série inteira é, portanto, uma consulta à parte, sob
   * demanda (ver `TransactionsService.series`).
   */
  protected openSeries(item: Transaction): void {
    this.seriesOf.set(item);
    this.series.set([]);
    this.seriesError.set('');
    this.seriesLoading.set(true);
    this.service.series(seriesRootId(item)).subscribe({
      next: (parcels) => {
        this.series.set(parcels);
        this.seriesLoading.set(false);
      },
      error: () => {
        this.seriesLoading.set(false);
        this.seriesError.set('Não foi possível carregar as parcelas desta série.');
      },
    });
  }
}

/**
 * Os meses de competência distintos das linhas gravadas, menos o da tela.
 *
 * `competenceDate` vem `YYYY-MM-DD` e o recorte da tela é `YYYY-MM`. Fica
 * fora do componente para ter teste próprio: é a parte que decide se a frase
 * aparece, e ela precisa ficar MUDA quando tudo caiu no mês visível — um
 * aviso que aparece sempre deixa de ser lido.
 */
export function monthsOutsideCurrent(rows: Transaction[], current: string): string[] {
  const months = rows
    .map((row) => (row.competenceDate ?? '').slice(0, 7))
    .filter((month) => month.length === 7 && month !== current.slice(0, 7));
  return [...new Set(months)].sort();
}
