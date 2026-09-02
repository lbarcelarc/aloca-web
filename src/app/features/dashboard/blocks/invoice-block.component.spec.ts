import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { DashboardStore } from '../dashboard.store';
import { InvoiceBlockComponent } from './invoice-block.component';
import { figurasSemIdioma, figurasSobrescritas } from '../../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../../shared/testing/card-guard';
import { assertIconesDecorativos } from '../../../shared/testing/icon-guard';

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

describe('InvoiceBlockComponent', () => {
  let fixture: ComponentFixture<InvoiceBlockComponent>;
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
    fixture = TestBed.createComponent(InvoiceBlockComponent);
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
    assertIconesDecorativos(fixture.nativeElement as HTMLElement);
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

  /**
   * A BARRA DE LIMITE NA INÍCIO, e o terceiro número que ela trouxe.
   */
  describe('limite do cartão', () => {
    const limite = (over: Record<string, unknown> = {}) => ({
      creditLimit: '5000.00',
      committed: '2500.00',
      available: '2500.00',
      usedPercent: 50,
      usedPercentRaw: 50,
      overLimit: false,
      answers: 'Quanto do limite deste cartão já está comprometido.',
      doesNotAnswer: 'O número é um PISO: conta só o que foi lançado aqui.',
      ...over,
    });

    it('desenha a barra quando há UM cartão com limite', () => {
      const text = render(
        summary({ creditCardDebt: '1700.00' }),
        [card({ currentBalance: '-1700.00', creditLimit: '5000.00', limit: limite() })],
        [invoice()],
      );
      expect(text).toContain('R$ 2.500,00');
      expect(text).toContain('Ainda cabem');
    });

    it('TESTE PELO NEGATIVO: sem limite cadastrado NÃO há barra', () => {
      // Barra vazia leria "folgado" e barra em zero leria "esgotado".
      const host = fixture.nativeElement as HTMLElement;
      render(summary(), [card({ creditLimit: null, limit: null })], [invoice()]);
      expect(host.querySelector('app-limit-bar')).toBeNull();
    });

    it('TESTE PELO NEGATIVO: com DOIS cartões não há barra', () => {
      // Um "limite total" somaria denominadores de cartões diferentes — e um
      // deles pode nem ter limite cadastrado.
      const host = fixture.nativeElement as HTMLElement;
      render(
        summary({ creditCardCount: 2 }),
        [
          card({ limit: limite() }),
          card({ id: 2, name: 'Itaú', limit: limite() }),
        ],
        [invoice(), invoice({ accountId: 2 })],
      );
      expect(host.querySelector('app-limit-bar')).toBeNull();
    });

    /**
     * ⚠️ O TERCEIRO NÚMERO SE EXPLICA. A dívida acima aplica o corte pela
     * data em que o cartão entrou aqui e a barra não aplica — limite ocupado
     * é limite ocupado. Visto na tela rodando: dívida R$ 1.700,00 logo acima
     * de uma barra marcando R$ 2.500,00, sem nada dizendo por quê.
     */
    it('explica por que a barra conta mais que a dívida logo acima', () => {
      const text = render(
        summary({ creditCardDebt: '1700.00' }),
        [
          card({
            currentBalance: '-1700.00',
            disregardedBeforeInitialDate: { count: 1, net: '-800.00' },
            limit: limite(),
          }),
        ],
        [invoice()],
      );
      expect(text).toContain('A barra conta também 1 compra anterior');
    });

    it('TESTE PELO NEGATIVO: sem compra desconsiderada, a frase NÃO aparece', () => {
      // Os dois números são iguais aí, e não haveria o que explicar.
      const text = render(
        summary({ creditCardDebt: '2500.00' }),
        [card({ currentBalance: '-2500.00', limit: limite() })],
        [invoice()],
      );
      expect(text).not.toContain('A barra conta também');
    });
  });
});
