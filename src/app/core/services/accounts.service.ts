import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Account,
  AccountEntity,
  AccountUpdateResult,
  CardInvoice,
  AccountsSummary,
  CreateAccountPayload,
  UpdateAccountPayload,
} from '../models/account.models';

/**
 * Contas de caixa. Mesma escolha de categorias e corretoras: a lista fica num
 * signal porque três telas dependem dela — o cadastro, o formulário de
 * lançamento e a Início — e o cold start do Render torna caro recarregar a
 * cada navegação.
 *
 * ARQUIVADA NUNCA CHEGA AO FORMULÁRIO DE LANÇAMENTO, e a garantia é dupla,
 * como em categorias: a API só devolve arquivada com `includeArchived=true`, e
 * `active` filtra de novo aqui. A segunda barreira existe porque a tela de
 * contas PRECISA carregar as arquivadas para poder desarquivá-las, e ela
 * compartilha este signal com quem lança.
 */
@Injectable({ providedIn: 'root' })
export class AccountsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/accounts`;

  private readonly accountsSignal = signal<Account[]>([]);
  readonly accounts = this.accountsSignal.asReadonly();

  readonly active = computed(() => this.accounts().filter((item) => !item.archivedAt));

  /** Contas de caixa ativas — as que recebem lançamento comum e transferência. */
  readonly cash = computed(() => this.active().filter((item) => item.type !== 'CREDIT_CARD'));
  /** Cartões ativos — os que recebem compra pela rota própria. */
  readonly cards = computed(() => this.active().filter((item) => item.type === 'CREDIT_CARD'));

  /**
   * A lista já respondeu ao menos uma vez.
   *
   * Existe para quem decide COMPORTAMENTO pela ausência de conta — o estado
   * vazio de Lançamentos manda cadastrar conta, e sem este sinal ele
   * apareceria no intervalo entre a tela abrir e a lista chegar, dizendo para
   * cadastrar algo que já existe. Continua `false` se a chamada falhar, e aí a
   * tela prefere não afirmar nada.
   */
  private readonly readySignal = signal(false);
  readonly ready = this.readySignal.asReadonly();
  readonly archived = computed(() => this.accounts().filter((item) => !!item.archivedAt));

  private loaded = false;
  /** O último recorte pedido, para o refresh depois de escrever manter o mesmo. */
  private includedArchived = false;

  /**
   * `includeArchived` é a string exata que a API espera — ela ignora '1' e
   * 'yes' de propósito, porque o default protege o invariante de não oferecer
   * conta arquivada em lançamento novo.
   */
  list(includeArchived = false): Observable<Account[]> {
    const params = includeArchived
      ? new HttpParams().set('includeArchived', 'true')
      : new HttpParams();
    this.includedArchived = includeArchived;
    return this.http.get<Account[]>(this.url, { params }).pipe(
      tap((accounts) => {
        this.accountsSignal.set(accounts);
        this.loaded = true;
        this.readySignal.set(true);
      }),
    );
  }

  /** Evita refazer a chamada quando a lista só serve para preencher um seletor. */
  ensureLoaded(): void {
    if (this.loaded) return;
    this.list().subscribe({ error: () => undefined });
  }

  /** Saldo consolidado das contas ATIVAS — o número da Início. */
  summary(): Observable<AccountsSummary> {
    return this.http.get<AccountsSummary>(`${this.url}/summary`);
  }

  /**
   * ---- escrita ----
   *
   * TODA escrita recarrega a lista em vez de costurar a resposta no signal, e
   * isso não é preguiça: `POST`, `PATCH`, `/archive` e `/unarchive` devolvem a
   * ENTIDADE, sem os campos derivados — não vem `currentBalance`, não vem
   * `paidIncome`, não vem `disregardedBeforeInitialDate` (conferido contra a
   * produção em 20/08/2026). Enfiar essa resposta na lista colocaria lá uma
   * conta sem saldo, e a tela renderizaria vazio no lugar do número.
   *
   * O `AccountWithBalance` só existe em `GET /accounts`, porque o saldo custa
   * uma varredura dos lançamentos e a API não a faz em resposta de escrita.
   *
   * Quem chama recebe a entidade crua, que é o suficiente para o único uso
   * fora daqui: pegar o `id` recém-criado e selecioná-lo no formulário.
   */
  create(payload: CreateAccountPayload): Observable<AccountEntity> {
    return this.http.post<AccountEntity>(this.url, payload).pipe(tap(() => this.refresh()));
  }

  /**
   * A resposta pode trazer `closingRuleChangeWarning` — mudar o dia de
   * fechamento não reatribui o que já existe, e quem chama precisa mostrar
   * isso em vez de descartar.
   */
  update(id: string, payload: UpdateAccountPayload): Observable<AccountUpdateResult> {
    return this.http
      .patch<AccountUpdateResult>(`${this.url}/${id}`, payload)
      .pipe(tap(() => this.refresh()));
  }

  /** Meses de fatura do cartão, do mais novo para o mais antigo (`YYYY-MM-01`). */
  invoiceMonths(accountId: string): Observable<string[]> {
    return this.http.get<string[]>(`${this.url}/${accountId}/invoices`);
  }

  /** Uma fatura, identificada pelo mês de VENCIMENTO (`YYYY-MM`). */
  invoice(accountId: string, month: string): Observable<CardInvoice> {
    return this.http.get<CardInvoice>(`${this.url}/${accountId}/invoices/${month}`);
  }

  archive(id: string): Observable<AccountEntity> {
    return this.http
      .post<AccountEntity>(`${this.url}/${id}/archive`, {})
      .pipe(tap(() => this.refresh()));
  }

  unarchive(id: string): Observable<AccountEntity> {
    return this.http
      .post<AccountEntity>(`${this.url}/${id}/unarchive`, {})
      .pipe(tap(() => this.refresh()));
  }

  /** Só conta sem lançamento; com histórico a API responde 409 pedindo arquivar. */
  remove(id: string): Observable<unknown> {
    return this.http.delete(`${this.url}/${id}`).pipe(
      tap(() => {
        // Aqui dá para tirar da lista na hora: a conta deixou de existir, e
        // não há campo derivado que precise vir do servidor.
        this.accountsSignal.update((all) => all.filter((item) => item.id !== id));
      }),
    );
  }

  private refresh(): void {
    this.list(this.includedArchived).subscribe({ error: () => undefined });
  }
}
