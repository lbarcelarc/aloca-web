import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { Account } from '../models/account.models';
import { AccountsService } from '../services/accounts.service';
import { TransactionsService } from '../services/transactions.service';
import { refreshOnWriteInterceptor } from './refresh-on-write.interceptor';

function conta(saldo: string): Account {
  return {
    id: 1,
    name: 'Cartão',
    type: 'CREDIT_CARD',
    closingDay: 4,
    dueDay: 11,
    initialBalance: '0.00',
    initialDate: '2026-08-25',
    paidIncome: '0.00',
    paidExpense: '0.00',
    transfersIn: '0.00',
    transfersOut: '0.00',
    currentBalance: saldo,
    disregardedBeforeInitialDate: { count: 0, net: '0.00' },
    archivedAt: null,
  } as Account;
}

/**
 * O NÚMERO DERIVADO NÃO PODE FICAR NO VALOR ANTERIOR DEPOIS DA ESCRITA.
 *
 * Medido na produção em 25/08/2026: salvar uma compra de R$ 1.200,00 em 12x
 * deixava Faturas dizendo "Dívida no cartão R$ 0,00" ao lado de uma fatura de
 * R$ 100,00 — a lista de contas em memória era a de antes da compra, e só
 * corrigia num recarregamento da página.
 *
 * Estes testes exercitam a GARANTIA, não uma tela: a recarga não depende de
 * quem escreve lembrar de pedi-la.
 */
describe('recarga depois de escrever', () => {
  let http: HttpTestingController;
  let accounts: AccountsService;
  let transactions: TransactionsService;

  const URL = `${environment.apiUrl}/accounts`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([refreshOnWriteInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    accounts = TestBed.inject(AccountsService);
    transactions = TestBed.inject(TransactionsService);
  });

  /** A lista já carregada, como fica depois que uma tela abriu. */
  function carrega(saldo = '0.00'): void {
    accounts.list().subscribe();
    http.expectOne((r) => r.url === URL).flush([conta(saldo)]);
  }

  it('a compra no cartão não deixa a dívida anterior na memória', () => {
    carrega('0.00');
    expect(accounts.accounts()[0].currentBalance).toBe('0.00');

    transactions
      .cardPurchase({
        type: 'EXPENSE',
        accountId: 1,
        categoryId: 2,
        description: 'Compra',
        amount: '1200.00',
        purchaseDate: '2026-08-25',
        installmentTotal: 12,
      })
      .subscribe();
    http.expectOne(`${environment.apiUrl}/transactions/card-purchase`).flush([]);

    // A recarga sai sozinha: nada em `cardPurchase` pede por ela.
    http.expectOne((r) => r.url === URL).flush([conta('-1200.00')]);

    expect(accounts.accounts()[0].currentBalance).toBe('-1200.00');
    // TESTE PELO NEGATIVO — a asserção que o defeito reprova.
    expect(accounts.accounts()[0].currentBalance).not.toBe('0.00');
  });

  it('a transferência que paga a fatura também recarrega', () => {
    carrega('-100.00');

    transactions
      .transfer({
        fromAccountId: 3,
        toAccountId: 1,
        amount: '100.00',
        description: 'Pagamento da fatura',
        competenceDate: '2026-09-01',
        dueDate: '2026-09-11',
      })
      .subscribe();
    http.expectOne(`${environment.apiUrl}/transactions/transfer`).flush({ id: 4 });

    http.expectOne((r) => r.url === URL).flush([conta('0.00')]);
    expect(accounts.accounts()[0].currentBalance).toBe('0.00');
  });

  /**
   * A propriedade que faz isto ser garantia e não disciplina: a regra não é
   * uma lista de rotas conhecidas. Uma escrita de feature que ainda não
   * existe já nasce coberta.
   */
  it('uma rota de escrita que ainda não existe já invalida', () => {
    carrega('0.00');

    TestBed.inject(HttpClient)
      .post(`${environment.apiUrl}/rota-que-ainda-nao-existe`, {})
      .subscribe();
    http.expectOne(`${environment.apiUrl}/rota-que-ainda-nao-existe`).flush({});

    http.expectOne((r) => r.url === URL).flush([conta('-50.00')]);
    expect(accounts.accounts()[0].currentBalance).toBe('-50.00');
  });

  /**
   * ⚠️ **EDITAR O NOME NÃO PODE RECARREGAR AS QUATRO LISTAS DE RAIZ.**
   * `PATCH /users/me` aceita só `name` — medido contra a API em 10/09/2026 —,
   * e nome de usuário não entra em conta, categoria, corretora nem ativo. Sem
   * a isenção, trocar o próprio nome pagaria o cold start do Render para
   * reconfirmar quatro listas que não mudaram.
   *
   * A exceção é ESCRITA, como manda a regra do interceptor: o padrão continua
   * sendo invalidar, e é por isso que o teste da rota que ainda não existe
   * segue logo acima.
   */
  it('TESTE PELO NEGATIVO: editar o perfil não recarrega cache nenhum', () => {
    carrega('0.00');

    TestBed.inject(HttpClient)
      .patch(`${environment.apiUrl}/users/me`, { name: 'Lucas Barcelar' })
      .subscribe();
    http.expectOne(`${environment.apiUrl}/users/me`).flush({ id: 1, name: 'Lucas Barcelar' });

    http.expectNone((r) => r.url === URL);
  });

  it('TESTE PELO NEGATIVO: leitura não recarrega — senão seria laço infinito', () => {
    carrega('0.00');

    accounts.summary().subscribe({ error: () => undefined });
    http.expectOne(`${URL}/summary`).flush({
      totalBalance: '0.00',
      accountCount: 1,
      creditCardDebt: '0.00',
      creditCardCount: 1,
    });

    // Nenhuma busca de contas foi disparada pela leitura.
    http.expectNone((r) => r.url === URL);
  });

  it('TESTE PELO NEGATIVO: escrita que FALHA não recarrega', () => {
    carrega('0.00');

    transactions.remove(5).subscribe({ error: () => undefined });
    http
      .expectOne(`${environment.apiUrl}/transactions/5`)
      .flush({ message: 'Linha vinculada' }, { status: 409, statusText: 'Conflict' });

    http.expectNone((r) => r.url === URL);
  });

  it('TESTE PELO NEGATIVO: sem lista carregada, escrever não busca nada', () => {
    // É o caso do login: a sessão nem existe, e uma busca de contas aqui
    // sairia sem token.
    transactions
      .transfer({
        fromAccountId: 7,
        toAccountId: 8,
        amount: '1.00',
        description: 'x',
        competenceDate: '2026-08-01',
        dueDate: '2026-08-10',
      })
      .subscribe();
    http.expectOne(`${environment.apiUrl}/transactions/transfer`).flush({ id: 4 });

    http.expectNone((r) => r.url === URL);
  });

  it('duas escritas seguidas não deixam a resposta velha vencer', () => {
    carrega('0.00');

    transactions.markPaid(5).subscribe();
    http.expectOne(`${environment.apiUrl}/transactions/5/pay`).flush({ id: 5 });
    const primeira = http.expectOne((r) => r.url === URL);

    // Segunda escrita com a primeira recarga ainda no ar: ela não abre uma
    // busca concorrente, cuja resposta poderia chegar por último com o estado
    // anterior.
    transactions.markPaid(6).subscribe();
    http.expectOne(`${environment.apiUrl}/transactions/6/pay`).flush({ id: 6 });
    http.expectNone((r) => r.url === URL);

    primeira.flush([conta('-10.00')]);

    // Ao terminar, a busca adiada sai — e é ela que traz o estado das duas.
    http.expectOne((r) => r.url === URL).flush([conta('-20.00')]);
    expect(accounts.accounts()[0].currentBalance).toBe('-20.00');
  });
});
