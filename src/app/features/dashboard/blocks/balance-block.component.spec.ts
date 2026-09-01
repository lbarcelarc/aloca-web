import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { DashboardStore } from '../dashboard.store';
import { BalanceBlockComponent } from './balance-block.component';
import { figurasSemIdioma, figurasSobrescritas } from '../../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../../shared/testing/card-guard';

/**
 * A COMPARAÇÃO DÍVIDA × FATURA, LIDA NA TELA.
 *
 * Este bloco não tinha teste, e a frase que ele imprimia era uma afirmação sem
 * conferência: "inclui as parcelas que vencem nos próximos meses, por isso é
 * maior que a fatura". Medido na produção em 25/08/2026, ela apareceu sob uma
 * dívida de R$ 0,00 logo abaixo de uma fatura de R$ 455,00 — dizendo que zero
 * era o maior dos dois. A causa é o corte por `initialDate` do cartão, que a
 * fatura não tem.
 *
 * Nada disso aparece em teste que chama método: o `computed` estava certo o
 * tempo todo, o que faltava era a tela usá-lo.
 */
function card(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    name: 'Nubank',
    type: 'CREDIT_CARD',
    closingDay: 4,
    dueDay: 11,
    initialBalance: '0.00',
    initialDate: '2026-08-24',
    paidIncome: '0.00',
    paidExpense: '0.00',
    transfersIn: '0.00',
    transfersOut: '0.00',
    currentBalance: '0.00',
    disregardedBeforeInitialDate: { count: 0, net: '0.00' },
    archivedAt: null,
    ...overrides,
  };
}

function invoice(overrides: Record<string, unknown> = {}) {
  return {
    accountId: 1,
    accountName: 'Nubank',
    referenceMonth: '2026-09-01',
    closingDate: '2026-09-04',
    dueDate: '2026-09-11',
    closed: false,
    convention: { identifiedBy: 'A fatura é identificada pelo mês em que VENCE' },
    purchases: '455.00',
    refunds: '0.00',
    total: '455.00',
    paid: '0.00',
    remaining: '455.00',
    items: [],
    ...overrides,
  };
}

function summary(overrides: Record<string, unknown> = {}) {
  return {
    totalBalance: '0.00',
    accountCount: 1,
    creditCardDebt: '0.00',
    creditCardCount: 1,
    generatedAt: '2026-08-25T18:12:04.512Z',
    ...overrides,
  };
}

describe('BalanceBlockComponent', () => {
  let fixture: ComponentFixture<BalanceBlockComponent>;
  let http: HttpTestingController;
  let store: DashboardStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        DashboardStore,
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    store = TestBed.inject(DashboardStore);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BalanceBlockComponent);
  });

  function render(
    consolidado: Record<string, unknown>,
    cartoes: Record<string, unknown>[],
    faturas: Record<string, unknown>[],
  ): string {
    store.loadBalance();
    http.expectOne((r) => r.url === `${environment.apiUrl}/accounts/summary`).flush(consolidado);
    fixture.detectChanges();
    http.match((r) => r.url === `${environment.apiUrl}/accounts`).forEach((r) => r.flush(cartoes));
    fixture.detectChanges();
    for (const fatura of faturas) {
      const call = http.match((r) =>
        r.url.startsWith(
          `${environment.apiUrl}/accounts/${fatura['accountId'] as string}/invoices/`,
        ),
      );
      call.forEach((r) => r.flush(fatura));
    }
    fixture.detectChanges();
    // A GUARDA DO POSTO, em toda renderização deste arquivo: dinheiro fora
    // de slot de figura, e corpo do posto decidido por regra de componente.
    expect(figurasSemIdioma(fixture.nativeElement as HTMLElement)).toEqual([]);
    expect(figurasSobrescritas(fixture.nativeElement as HTMLElement)).toEqual([]);
    expect(superficiesForaDoCartao(fixture.nativeElement as HTMLElement)).toEqual([]);
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
  }

  it('caso comum: a dívida é MAIOR que a fatura e a tela diz isso', () => {
    // 12x de 1.200: o limite inteiro foi comprometido hoje, a fatura cobra 100.
    const text = render(
      summary({ creditCardDebt: '1200.00' }),
      [card({ currentBalance: '-1200.00', paidExpense: '1200.00' })],
      [invoice({ total: '100.00' })],
    );

    expect(text).toContain('Inclui as parcelas dos próximos meses, por isso é maior que a fatura');
    expect(text).not.toContain('Menor que a fatura');
    expect(text).not.toContain('Igual à fatura');
  });

  it('dívida zerada por corte de data: a tela NÃO afirma que é a maior', () => {
    // O caso medido: 4 compras anteriores ao initialDate do cartão.
    const text = render(
      summary({ creditCardDebt: '0.00' }),
      [card({ disregardedBeforeInitialDate: { count: 4, net: '-535.00' } })],
      [invoice()],
    );

    // TESTE PELO NEGATIVO: a frase falsa não pode estar na tela.
    expect(text).not.toContain('por isso é maior que a fatura');
    // A REGRA GERAL NÃO É DITA NO CASO QUE A CONTRADIZ.
    expect(text).not.toContain('Inclui as parcelas dos próximos meses');
    expect(text).toContain('Menor que a fatura, e não é erro');
    expect(text).toContain('4 compras de antes de');
    expect(text).toContain('quando o cartão entrou aqui');
    // TESTE PELO NEGATIVO: nem o status interno nem o nome do campo de
    // cadastro chegam à tela.
    expect(text).not.toContain('paga(s)');
    expect(text).not.toContain('data de saldo inicial');
    expect(text).toContain('R$ 535,00');
    expect(text).not.toContain('-R$ 535,00');
  });

  it('igualdade: nenhuma das duas frases servia, e agora há uma', () => {
    const text = render(
      summary({ creditCardDebt: '455.00' }),
      [card({ currentBalance: '-455.00', paidExpense: '455.00' })],
      [invoice()],
    );

    expect(text).toContain('Igual à fatura');
    expect(text).not.toContain('maior que a fatura');
    expect(text).not.toContain('Menor que a fatura');
  });

  it('TESTE PELO NEGATIVO: com dois cartões não afirma comparação nenhuma', () => {
    // O outro lado seria a SOMA das faturas, e somar dinheiro no front é o
    // cálculo financeiro que este projeto não faz. Sem o par, nenhuma frase.
    const text = render(
      summary({ creditCardDebt: '1200.00', creditCardCount: 2 }),
      [
        card({ id: 1, currentBalance: '-700.00' }),
        card({ id: 2, name: 'Itaú', currentBalance: '-500.00' }),
      ],
      [invoice({ total: '100.00' }), invoice({ accountId: 2, total: '80.00' })],
    );

    expect(text).toContain('em 2 cartões');
    // Com dois cartões nenhuma comparação é afirmada — nem a regra geral,
    // que agora vive dentro do caso que ela explica.
    expect(text).not.toContain('maior que a fatura');
    expect(text).not.toContain('Menor que a fatura');
    expect(text).not.toContain('Igual à fatura');
    expect(text).not.toContain('Inclui as parcelas dos próximos meses');
  });

  it('TESTE PELO NEGATIVO: sem desconsiderado, não inventa razão para a diferença', () => {
    const text = render(summary({ creditCardDebt: '0.00' }), [card()], [invoice()]);

    expect(text).toContain('Menor que a fatura, e não é erro');
    expect(text).not.toContain('de antes de');
    expect(text).toContain('a fatura conta todas as compras');
  });

  /**
   * A NOTA DO SALDO ENCOSTA NO SALDO.
   *
   * "Soma de N conta ativa, contando só o que já foi pago ou recebido"
   * explica o número do topo, e ficava DEPOIS do bloco do cartão — medido na
   * produção em 25/08/2026: ~290px abaixo do número que explica, com dois
   * outros números no meio. Ligar as duas exigia rolar de volta.
   */
  it('a explicação do saldo vem antes do bloco do cartão, não depois', () => {
    render(
      summary({ totalBalance: '0.00', creditCardDebt: '1200.00' }),
      [card({ currentBalance: '-1200.00' })],
      [invoice({ total: '100.00' })],
    );
    const root = fixture.nativeElement as HTMLElement;
    const nota = root.querySelector('.basis');
    const cartoes = root.querySelector('.cards');

    expect(nota).not.toBeNull();
    expect(cartoes).not.toBeNull();
    // DOCUMENT_POSITION_FOLLOWING: `cartoes` vem DEPOIS de `nota`.
    expect(nota!.compareDocumentPosition(cartoes!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('TESTE PELO NEGATIVO: sem cartão a nota continua logo abaixo do número', () => {
    render(summary({ creditCardCount: 0, creditCardDebt: '0.00' }), [], []);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('.cards')).toBeNull();
    expect(root.querySelector('.basis')).not.toBeNull();
  });

  /**
   * A LISTA DE CONTAS QUE COMPÕEM O TOTAL — adição desta rodada.
   *
   * A frase acima dela diz QUANTAS contas somam; a lista diz QUAIS, que é a
   * pergunta seguinte de quem não reconhece o total.
   */
  describe('de que o total é feito', () => {
    const conta = (id: number, name: string, currentBalance: string) => ({
      id,
      name,
      type: 'CHECKING',
      currentBalance,
      archivedAt: null,
      initialBalance: '0.00',
      initialDate: '2026-01-01',
      paidIncome: '0.00',
      paidExpense: '0.00',
      transfersIn: '0.00',
      transfersOut: '0.00',
      disregardedBeforeInitialDate: { count: 0, net: '0.00' },
    });

    const CARTAO = {
      ...conta(9, 'Nubank', '-3106.40'),
      type: 'CREDIT_CARD',
      closingDay: 3,
      dueDay: 10,
    };

    it('lista as contas que somam o total, com o saldo de cada uma', () => {
      const texto = render(
        summary({ totalBalance: '8288.45', accountCount: 2, creditCardCount: 0 }),
        [conta(1, 'Conta Inter', '6108.45'), conta(2, 'Poupança Caixa', '2180.00')],
        [],
      );

      expect(texto).toContain('Conta Inter');
      expect(texto).toContain('6.108,45');
      expect(texto).toContain('Poupança Caixa');
      expect(texto).toContain('2.180,00');
    });

    it('O CARTÃO NÃO ENTRA NA LISTA — acima dela há um TOTAL de saldo', () => {
      // Uma linha de dívida sob um total de saldo é lida como parcela dele.
      // O cartão tem seção própria, logo abaixo, com fatura e dívida.
      render(
        summary({ totalBalance: '6108.45', accountCount: 1, creditCardCount: 1 }),
        [conta(1, 'Conta Inter', '6108.45'), CARTAO],
        [],
      );
      const itens = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('.accounts li'),
      ).map((li) => li.textContent ?? '');

      expect(itens.some((t) => t.includes('Nubank'))).toBe(false);
    });

    it('a soma da lista é o total: lista e total falam do mesmo dinheiro', () => {
      // Se divergissem, a lista seria pior que a ausência dela.
      render(
        summary({ totalBalance: '8288.45', accountCount: 2, creditCardCount: 0 }),
        [conta(1, 'Conta Inter', '6108.45'), conta(2, 'Poupança Caixa', '2180.00'), CARTAO],
        [],
      );
      const centavos = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('.accounts strong'),
      )
        .map((el) => (el.textContent ?? '').replace(/[^\d]/g, ''))
        .reduce((soma, v) => soma + BigInt(v || '0'), 0n);

      expect(centavos).toBe(828845n);
    });

    it('com UMA conta só, a lista não aparece — repetiria o número de cima', () => {
      render(
        summary({ totalBalance: '6108.45', accountCount: 1, creditCardCount: 0 }),
        [conta(1, 'Conta Inter', '6108.45')],
        [],
      );

      expect((fixture.nativeElement as HTMLElement).querySelector('.accounts')).toBeNull();
    });
  });
});
