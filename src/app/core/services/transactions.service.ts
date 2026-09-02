import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CreateCardPurchasePayload,
  CreateTransactionPayload,
  CreateTransferPayload,
  Transaction,
  TransactionFilters,
  TransactionsSummary,
  UpdateTransactionPayload,
  UpdateTransactionSeriesPayload,
} from '../models/cash-flow.models';
import { toApiMonth } from '../../shared/format/month';

/**
 * Transações. Mora em `core/` porque o dashboard também consome: ele conta
 * os lançamentos pendentes do mês (contagem, não soma).
 *
 * Sem cache em signal: a lista é sempre a de um mês específico e
 * muda a cada pagamento, edição ou exclusão — quem exibe é dono do estado.
 */
/**
 * Recorte do resumo. Espelha os filtros da lista de lançamentos, menos
 * `status` e `type`, que a rota de resumo não aceita — ela já devolve a
 * quebra por status e por tipo dentro do payload.
 */
export interface TransactionsSummaryFilters {
  month?: string;
  accountId?: number | null;
  categoryId?: number | null;
}

@Injectable({ providedIn: 'root' })
export class TransactionsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/transactions`;

  list(filters: TransactionFilters = {}): Observable<Transaction[]> {
    let params = new HttpParams();
    if (filters.month) params = params.set('month', toApiMonth(filters.month));
    if (filters.status) params = params.set('status', filters.status);
    if (filters.type) params = params.set('type', filters.type);
    if (filters.categoryId) params = params.set('categoryId', filters.categoryId);
    /*
     * ⚠️ ELE FALTAVA, e o defeito era mudo: `TransactionFilters` declara
     * `accountId`, a tela de Lançamentos o passava, e este método montava
     * todos os outros parâmetros menos este. A lista voltava com o mês
     * INTEIRO enquanto a tela escrevia "Mostrando só o que passou em X" por
     * cima dela — a tela afirmando um recorte que não existia.
     *
     * Não quebrava nada visível: a lista carrega, nada estoura, e só quem
     * conferisse linha a linha perceberia. Achado em 02/09/2026, ao ligar os
     * chips de filtro; anterior a esta rodada.
     */
    if (filters.accountId) params = params.set('accountId', filters.accountId);
    return this.http.get<Transaction[]>(this.url, { params });
  }

  /**
   * Totais do mês somados pelo banco. Existe para o front não precisar somar
   * dinheiro em JS — antes disso o dashboard só podia contar lançamentos.
   *
   * **Recebe um objeto, e não três posicionais.** `accountId` e `categoryId`
   * são os dois `number | undefined`: posicionais, trocar um pelo outro
   * compila, e o resumo sairia de um recorte que ninguém pediu — errado por
   * pouco e em silêncio, que é o pior desfecho num número de dinheiro.
   *
   * Os filtros recortam o resumo INTEIRO, `byCategory` incluído. É o que
   * permite os cards de Lançamentos espelharem a lista: total do mês inteiro
   * acima de uma lista recortada era o defeito que eles existem para fechar.
   */
  summary(filters: TransactionsSummaryFilters = {}): Observable<TransactionsSummary> {
    let params = new HttpParams();
    if (filters.month) params = params.set('month', toApiMonth(filters.month));
    if (filters.accountId) params = params.set('accountId', filters.accountId);
    if (filters.categoryId) params = params.set('categoryId', filters.categoryId);
    return this.http.get<TransactionsSummary>(`${this.url}/summary`, { params });
  }

  /**
   * A API devolve **lista** também no lançamento simples (verificado contra a
   * produção): um parcelamento em N vezes volta com N registros, e um
   * lançamento sem parcelamento volta com um registro dentro de uma lista. O
   * `Array.isArray` abaixo é defensivo — normaliza caso um único objeto
   * apareça — e deixa quem chama tratar sempre do mesmo jeito.
   */
  create(payload: CreateTransactionPayload): Observable<Transaction[]> {
    return this.http
      .post<Transaction | Transaction[]>(this.url, payload)
      .pipe(map((created) => (Array.isArray(created) ? created : [created])));
  }

  update(id: number, payload: UpdateTransactionPayload): Observable<Transaction> {
    return this.http.patch<Transaction>(`${this.url}/${id}`, payload);
  }

  /**
   * Edita a parcela indicada e as futuras da mesma série. A API só aplica nas
   * parcelas PENDING — as já pagas não entram na resposta e não são alteradas.
   */
  updateSeries(id: number, payload: UpdateTransactionSeriesPayload): Observable<Transaction[]> {
    return this.http.patch<Transaction[]>(`${this.url}/${id}/series`, payload);
  }

  markPaid(id: number): Observable<Transaction> {
    // Sem `paidAt`: a API assume "agora", que é o caso de uso da tela.
    return this.http.patch<Transaction>(`${this.url}/${id}/pay`, {});
  }

  /**
   * Desfaz o pagamento: PAID volta a PENDING e `paidAt` é limpo.
   *
   * É o par que faltava para `/pay`, e existe porque lançamento pago é
   * imutável — a API recusa editar, cancelar ou excluir um pago, apontando
   * este endpoint. Enquanto pendente, o valor sai do saldo da conta: o
   * dinheiro volta a ser "previsto", não "movido".
   */
  unpay(id: number): Observable<Transaction> {
    return this.http.patch<Transaction>(`${this.url}/${id}/unpay`, {});
  }

  /**
   * Compra no cartão de crédito.
   *
   * ROTA DIFERENTE PORQUE A FATURA É DERIVADA: a competência e o vencimento
   * saem do dia de fechamento do cartão, não do cliente. Mandar uma compra de
   * cartão por `POST /transactions` responde 400 apontando para cá — e quem
   * escolhe a rota é a tela, pelo TIPO da conta, para esse 400 nunca vazar
   * para o usuário.
   *
   * Devolve uma linha POR PARCELA, todas PAID: no cartão o dinheiro anda na
   * hora da compra. O pagamento ao banco é o outro evento, e é uma
   * transferência.
   */
  cardPurchase(payload: CreateCardPurchasePayload): Observable<Transaction[]> {
    return this.http.post<Transaction[]>(`${this.url}/card-purchase`, payload);
  }

  /**
   * Transferência entre contas próprias — endpoint separado, porque os campos
   * são incompatíveis com os de um lançamento (sem categoria, sem parcela).
   *
   * Devolve UM registro, não dois: a transferência é um evento com conta de
   * origem e de destino, e é isso que impede o par de sair de sincronia e
   * fazer dinheiro sumir ou nascer.
   */
  transfer(payload: CreateTransferPayload): Observable<Transaction> {
    return this.http.post<Transaction>(`${this.url}/transfer`, payload);
  }

  cancel(id: number): Observable<Transaction> {
    return this.http.patch<Transaction>(`${this.url}/${id}/cancel`, {});
  }

  remove(id: number): Observable<unknown> {
    return this.http.delete(`${this.url}/${id}`);
  }

  /**
   * Todas as parcelas de uma série, da primeira à última.
   *
   * Não existe endpoint de série na API, e a listagem por mês nunca traz duas
   * parcelas do mesmo parcelamento — então a única forma é pedir a lista sem
   * filtro de mês e recortar pelo id da raiz. É uma chamada cara, feita só sob
   * demanda, quando o usuário abre "ver série".
   *
   * A raiz da série é a **primeira parcela** (ver `cash-flow.models.ts`): ela
   * entra pelo próprio id, as demais pelo `parentTransactionId`.
   */
  series(rootId: number): Observable<Transaction[]> {
    return this.list().pipe(
      map((all) =>
        all
          .filter((item) => item.id === rootId || item.parentTransactionId === rootId)
          .sort((a, b) => a.installmentNumber - b.installmentNumber),
      ),
    );
  }
}

/** Id da raiz da série a que uma parcela pertence. */
export function seriesRootId(transaction: Transaction): number {
  return transaction.parentTransactionId ?? transaction.id;
}
