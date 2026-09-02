import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { DashboardStore } from '../dashboard.store';
import { MonthBlockComponent } from './month-block.component';
import { figurasSemIdioma, figurasSobrescritas } from '../../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../../shared/testing/card-guard';
import { assertIconesDecorativos } from '../../../shared/testing/icon-guard';

/** Molde do agregado, no formato que a API devolve. */
function summary(overrides: Record<string, unknown> = {}) {
  return {
    referenceMonth: '2026-08-01',
    income: {
      pending: '0.00',
      paid: '6500.00',
      canceled: '0.00',
      total: '6500.00',
      count: { pending: 0, paid: 1, canceled: 0 },
    },
    expense: {
      pending: '1200.00',
      paid: '300.00',
      canceled: '200.00',
      total: '1500.00',
      count: { pending: 2, paid: 1, canceled: 1 },
    },
    balance: { pending: '-1200.00', paid: '6200.00', total: '5000.00' },
    ...overrides,
  };
}

describe('MonthBlockComponent', () => {
  let fixture: ComponentFixture<MonthBlockComponent>;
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
    fixture = TestBed.createComponent(MonthBlockComponent);
  });

  function render(body: Record<string, unknown>, cards: Record<string, unknown>[] = []): string {
    store.loadMonthSummary();
    http.expectOne((r) => r.url === `${environment.apiUrl}/transactions/summary`).flush(body);
    fixture.detectChanges();
    // O bloco consulta a EXISTÊNCIA de cartão para não afirmar vazio à toa.
    http.match((r) => r.url === `${environment.apiUrl}/accounts`).forEach((r) => r.flush(cards));
    fixture.detectChanges();
    // A GUARDA DO POSTO, em toda renderização deste arquivo: dinheiro fora
    // de slot de figura, e corpo do posto decidido por regra de componente.
    expect(figurasSemIdioma(fixture.nativeElement as HTMLElement)).toEqual([]);
    expect(figurasSobrescritas(fixture.nativeElement as HTMLElement)).toEqual([]);
    expect(superficiesForaDoCartao(fixture.nativeElement as HTMLElement)).toEqual([]);
    assertIconesDecorativos(fixture.nativeElement as HTMLElement);
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\u00a0/g, ' ');
  }

  /** Um cartão, com o mínimo que `AccountsService.cards()` usa para filtrar. */
  const CARTAO = { id: 1, name: 'Nubank', type: 'CREDIT_CARD', archivedAt: null };

  /** Mês sem nenhum lançamento de competência — o caso que mentia. */
  function vazio() {
    const zero = {
      pending: '0.00',
      paid: '0.00',
      canceled: '0.00',
      total: '0.00',
      count: { pending: 0, paid: 0, canceled: 0 },
    };
    return summary({
      income: zero,
      expense: zero,
      balance: { pending: '0.00', paid: '0.00', total: '0.00' },
    });
  }

  it('mostra os totais exatamente como a API mandou, sem somar nada aqui', () => {
    const content = render(summary());

    expect(content).toContain('R$ 6.500,00');
    expect(content).toContain('R$ 1.500,00');
    expect(content).toContain('R$ 5.000,00');
    // O cancelado (200,00) veio no payload mas não é dinheiro: não aparece
    // como total nem entra em conta nenhuma.
    expect(content).not.toContain('R$ 1.700,00');
  });

  it('diz que o total inclui pendente, senão o número parece caixa realizado', () => {
    const content = render(summary());

    expect(content).toContain('pago ou não');
    expect(content).toContain('há pendências aí dentro');
    expect(content).toContain('Cancelados ficam de fora');
  });

  it('saldo negativo é dito com palavra, não só com cor', () => {
    const content = render(
      summary({ balance: { pending: '0.00', paid: '-800.00', total: '-800.00' } }),
    );

    expect(content).toContain('− R$ 800,00');
    expect(content).toContain('faltando');
  });

  it('mês sem nenhum lançamento convida a lançar, em vez de mostrar zeros', () => {
    const content = render(
      summary({
        income: {
          pending: '0.00',
          paid: '0.00',
          canceled: '0.00',
          total: '0.00',
          count: { pending: 0, paid: 0, canceled: 0 },
        },
        expense: {
          pending: '0.00',
          paid: '0.00',
          canceled: '0.00',
          total: '0.00',
          count: { pending: 0, paid: 0, canceled: 0 },
        },
        balance: { pending: '0.00', paid: '0.00', total: '0.00' },
      }),
    );

    expect(content).toContain('Nada lançado em');
    expect(content).toContain('Lance o primeiro');
  });

  /**
   * "NADA LANÇADO" NÃO PODE SER DITO SOZINHO QUANDO HÁ CARTÃO.
   *
   * O resumo é por COMPETÊNCIA, e no cartão competência é o mês da fatura.
   * Medido na produção em 25/08/2026: um cartão que fecha dia 4 põe tudo que
   * foi comprado entre 05/08 e 04/09 na fatura de setembro. O dono gastou
   * R$ 535 em agosto e a Início dizia "Nada lançado em agosto de 2026" —
   * verdadeiro no vocabulário do app, falso para quem lê.
   */
  describe('mês vazio', () => {
    it('com cartão: não afirma vazio, e diz onde a compra está', () => {
      const content = render(vazio(), [CARTAO]);

      // TESTE PELO NEGATIVO: a frase falsa não pode estar na tela.
      expect(content).not.toContain('Nada lançado em');
      expect(content).toContain('Nenhum lançamento em conta');
      expect(content).toContain('Compra no cartão não aparece aqui');
      expect(content).toContain('Ver faturas');
    });

    it('TESTE PELO NEGATIVO: sem cartão, a frase de sempre — e nada de fatura', () => {
      // Falar de fatura para quem não tem cartão é ruído permanente, e é o
      // jeito fácil de "resolver" isto errado.
      const content = render(vazio(), []);

      expect(content).toContain('Nada lançado em');
      expect(content).toContain('Lance o primeiro');
      expect(content).not.toContain('fatura');
      expect(content).not.toContain('Nenhum lançamento em conta');
    });
  });

  describe('mês com números', () => {
    it('com cartão: a nota permanente diz que o total não inclui a compra do mês', () => {
      const content = render(summary(), [CARTAO]);

      expect(content).toContain('Conta o que está lançado no mês');
      expect(content).toContain('Compra no cartão entra pelo mês da');
      expect(content).toContain('fatura');
    });

    it('TESTE PELO NEGATIVO: sem cartão, a nota não fala de fatura', () => {
      const content = render(summary(), []);

      expect(content).toContain('Conta o que está lançado no mês');
      expect(content).not.toContain('fatura');
    });

    /**
     * O RAMO DA TRANSFERÊNCIA, QUE NENHUM CASO RENDERIZAVA.
     *
     * A guarda do posto só vê o que o fixture desenha, e este arquivo nunca
     * mandava `transfers` — então o `somando R$ …` daquela frase ficava fora
     * do alcance dela e só apareceu na varredura da PRODUÇÃO. É o mesmo
     * modo de falha de sempre: verde porque não olhou, não porque está limpo.
     */
    it('a linha de transferência também passa pela guarda do posto', () => {
      const content = render(
        summary({
          transfers: { total: '2450.80', count: { pending: 0, paid: 2, canceled: 0 } },
        }),
        [CARTAO],
      );

      expect(content).toContain('Fora do resultado');
      expect(content).toContain('R$ 2.450,80');
    });
  });
});

/**
 * A QUALIFICAÇÃO SÓ APARECE QUANDO HÁ O QUE QUALIFICAR.
 *
 * "Cancelados ficam de fora" é garantia real — sem ela, quem cancelou um
 * lançamento procuraria o valor dele no total e não acharia. Mas era dita a
 * todo mundo, e a esmagadora maioria nunca cancelou nada: ali ela não protege
 * número nenhum, só ensina um estado do modelo.
 */
describe('MonthBlockComponent · a ressalva de cancelados', () => {
  let fixture: ComponentFixture<MonthBlockComponent>;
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
    fixture = TestBed.createComponent(MonthBlockComponent);
  });

  function render(body: Record<string, unknown>): string {
    store.loadMonthSummary();
    http.expectOne((r) => r.url === `${environment.apiUrl}/transactions/summary`).flush(body);
    fixture.detectChanges();
    http.match((r) => r.url === `${environment.apiUrl}/accounts`).forEach((r) => r.flush([]));
    fixture.detectChanges();
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
  }

  const semCancelado = {
    pending: '0.00',
    paid: '6500.00',
    canceled: '0.00',
    total: '6500.00',
    count: { pending: 0, paid: 1, canceled: 0 },
  };

  it('TESTE PELO NEGATIVO: sem nenhum cancelado, a ressalva não aparece', () => {
    const content = render(summary({ income: semCancelado, expense: semCancelado }));

    expect(content).not.toContain('Cancelados ficam de fora');
    // O que a frase qualifica de verdade continua: o total conta pendente.
    expect(content).toContain('Conta o que está lançado no mês');
  });

  it('com cancelado no mês, a ressalva volta inteira', () => {
    // `summary()` já traz `canceled: 1` na despesa — aqui ela precisa aparecer.
    const content = render(summary());

    expect(content).toContain('Cancelados ficam de fora');
  });
});
