import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import type { TransactionsSummaryFilters } from '../../../core/services/transactions.service';
import { TransactionsService } from '../../../core/services/transactions.service';
import { SignedValueComponent } from '../../../shared/components/signed-value.component';
import { CardComponent } from '../../../shared/components/card.component';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import type { TransactionsSummary } from '../../../core/models/cash-flow.models';
import { CacheRegistry, ServerCache } from '../../../core/cache/server-cache';

/**
 * Receitas, despesas e saldo do recorte ATUAL de Lançamentos.
 *
 * ⚠️ **ELE ESPELHA OS FILTROS DA LISTA, e é a razão de existir.** Um total do
 * mês inteiro acima de uma lista recortada por conta ou por categoria é um
 * número que não descreve nada do que está abaixo dele — e a pessoa não tem
 * como desconfiar, porque os dois estão na mesma tela. Foi por isso que estes
 * cards não existiam até a API aceitar `accountId` e `categoryId` no resumo.
 *
 * ⚠️ **DOIS DOS CINCO CHIPS A API NÃO EXPRESSA, e a tela DIZ isso em vez de
 * fingir.** O resumo aceita mês, conta e categoria; não aceita `type`,
 * `status`, nem "qualquer cartão" (que é filtro de cliente, porque a rota
 * recorta UMA conta). Com um desses chips ligado, o card continua sendo do
 * mês/conta/categoria e ganha uma linha dizendo que não segue o chip.
 *
 * A alternativa — somar as linhas da lista no cliente — está fora de questão:
 * somar dinheiro em JS é o que este endpoint existe para evitar.
 */
@Component({
  selector: 'app-summary-strip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SignedValueComponent, CardComponent, MoneyPipe],
  templateUrl: './summary-strip.component.html',
  styleUrl: './summary-strip.component.scss',
})
export class SummaryStripComponent implements ServerCache {
  private readonly transactions = inject(TransactionsService);

  readonly month = input.required<string>();
  readonly accountId = input<number | null>(null);
  readonly categoryId = input<number | null>(null);
  /** O chip ativo da lista, só para saber se há recorte que não viaja. */
  readonly chip = input<string>('tudo');

  protected readonly data = signal<TransactionsSummary | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal(false);

  /** Há recorte de conta ou de categoria? Muda a frase, não o número. */
  protected readonly narrowed = computed(
    () => this.accountId() !== null || this.categoryId() !== null,
  );

  /**
   * O chip escolhido NÃO viaja para o resumo.
   *
   * "tudo" é ausência de chip. Os outros quatro recortam a lista de um jeito
   * que a rota de resumo não tem como reproduzir — e ficar calado faria os
   * cards parecerem o total do que está listado.
   */
  protected readonly chipIgnored = computed(() => this.chip() !== 'tudo');

  private readonly caches = inject(CacheRegistry);
  private readonly destroyRef = inject(DestroyRef);

  /**
   * O recorte da última busca, para a recarga pós-escrita repetir o MESMO.
   *
   * Ele também é a guarda do no-op que o `ServerCache` exige: enquanto nada
   * foi buscado, `refreshAfterWrite` não busca nada.
   */
  private ultimoRecorte: TransactionsSummaryFilters | null = null;

  constructor() {
    // Recarrega quando QUALQUER entrada muda. Ler as três aqui é o que amarra
    // o card à lista: se um recorte novo aparecer e não for lido, o card
    // passa a mentir em silêncio — o defeito exato que ele veio corrigir.
    effect(() => {
      this.ultimoRecorte = {
        month: this.month(),
        accountId: this.accountId(),
        categoryId: this.categoryId(),
      };
      this.fetch(this.ultimoRecorte);
    });

    // DEPOIS DE ESCREVER, OS TRÊS NÚMEROS SE ATUALIZAM — sem F5.
    //
    // As entradas do card não mudam quando se salva um lançamento: o mês, a
    // conta e a categoria continuam os mesmos, então o `effect` não reroda e
    // o `reload()` da tela recarrega só a LISTA. Medido na produção em
    // 05/09/2026: salvar uma receita de R$ 7.850,00 deixava "Entrou R$ 0,00 ·
    // 0 receitas" em cima da linha que acabara de aparecer — a tela afirmando
    // um número que ela mesma já tinha desmentido logo abaixo.
    //
    // A causa é a que o `CacheRegistry` já resolve para as listas de raiz:
    // quem escreve não é quem exibe. Como o estado mora no componente e não
    // num serviço `root`, ele se registra e sai do registro ao ser destruído
    // — mesmo desenho do bloco de patrimônio de Investimentos.
    this.caches.register(this);
    this.destroyRef.onDestroy(() => this.caches.unregister(this));
  }

  refreshAfterWrite(): void {
    if (!this.ultimoRecorte) return;
    this.fetch(this.ultimoRecorte);
  }

  private fetch(filters: TransactionsSummaryFilters): void {
    this.loading.set(true);
    this.error.set(false);
    this.transactions.summary(filters).subscribe({
      next: (data) => {
        this.data.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
        // O dado antigo é DESCARTADO no erro. Mantê-lo deixaria na tela um
        // total do recorte anterior sob os filtros novos — pior que campo
        // vazio, porque parece atual.
        this.data.set(null);
      },
    });
  }

  /**
   * "23 despesas · 4 pendentes" — a `note-2` do protótipo.
   *
   * ⚠️ **O PENDENTE SÓ APARECE QUANDO EXISTE.** "23 despesas · 0 pendentes" é
   * ruído com cara de informação, e uma linha que aparece sempre deixa de ser
   * lida — é a mesma razão pela qual o aviso de onde a compra caiu fica mudo
   * quando tudo caiu no mês visível.
   *
   * CANCELADO NÃO ENTRA NA CONTAGEM porque não entra no total logo acima:
   * contá-lo aqui faria a linha descrever um conjunto maior que o número que
   * ela qualifica.
   */
  protected contagem(
    count: { pending: number; paid: number },
    singular: string,
    plural: string,
  ): string {
    const total = count.pending + count.paid;
    const base = `${total} ${total === 1 ? singular : plural}`;
    if (count.pending === 0) return base;
    return `${base} · ${count.pending} ${count.pending === 1 ? 'pendente' : 'pendentes'}`;
  }

  /** De quantos lançamentos este saldo é feito. Fato inteiro, nunca razão. */
  protected quantosLancamentos(data: TransactionsSummary): string {
    const total =
      data.income.count.pending +
      data.income.count.paid +
      data.expense.count.pending +
      data.expense.count.paid;
    return `${total} ${total === 1 ? 'lançamento' : 'lançamentos'}`;
  }

  /** Há pendência dentro dos números? A frase do rodapé depende disso. */
  protected readonly hasPending = computed(() => {
    const data = this.data();
    return !!data && (/[1-9]/.test(data.income.pending) || /[1-9]/.test(data.expense.pending));
  });

  protected readonly hasCanceled = computed(() => {
    const data = this.data();
    return !!data && data.income.count.canceled + data.expense.count.canceled > 0;
  });

  /**
   * Transferências do recorte, ou `null`.
   *
   * Filtrando por CATEGORIA elas são sempre zero, e não é bug: transferência
   * não tem categoria (o banco a proíbe), então nenhuma sobrevive ao recorte.
   * O `null` faz a linha sumir em vez de afirmar "0 transferências", que
   * pareceria informação.
   */
  protected readonly transfers = computed(() => {
    const moved = this.data()?.transfers;
    if (!moved) return null;
    return moved.count.pending + moved.count.paid > 0 ? moved : null;
  });
}
