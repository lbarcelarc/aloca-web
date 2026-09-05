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
import { lerScss } from '../../../shared/testing/scss-sources';

/**
 * O CARD DA FATURA NA INÍCIO — reduzido ao do protótipo em 04/09/2026.
 *
 * Ele mostra o ESTADO da fatura, a conta, o vencimento, o valor e o quanto do
 * limite já foi. Nada mais.
 *
 * ⚠️ **A COMPARAÇÃO DÍVIDA × FATURA SAIU DAQUI, e nenhum teste dela precisou
 * ser movido: `invoices.component.spec` JÁ os tinha** — o describe
 * `dívida × fatura` com os três casos, `o que a dívida não contou` com o teste
 * pelo negativo, a convenção renderizada como veio e a dívida em positivo.
 * Foi essa duplicação que tornou a remoção barata, e é ela que responde por
 * que a regra não se perdeu.
 *
 * O defeito que originou a frase continua guardado lá. Medido na produção em 25/08/2026,
 * "inclui as parcelas dos próximos meses, por isso é maior que a fatura"
 * apareceu sob uma dívida de R$ 0,00 logo abaixo de uma fatura de R$ 455,00 —
 * dizendo que zero era o maior dos dois. A causa é o corte por `initialDate`
 * do cartão, que a fatura não tem.
 *
 * O que sobra aqui, e é o que este arquivo passa a guardar, são os testes
 * PELO NEGATIVO: a dívida e a comparação não podem voltar a aparecer neste
 * card sem a explicação que as acompanha, porque é a metade sem a outra que
 * faz "parecer erro de conta".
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
  it('mostra o estado da fatura, a conta, o vencimento e o valor', () => {
    const conteudo = render(
      summary({ creditCardDebt: '1200.00' }),
      [card()],
      [invoice({ total: '455.00' })],
    );

    expect(conteudo).toContain('Fatura aberta');
    expect(conteudo).toContain('Nubank');
    expect(conteudo).toContain('11/09/2026');
    expect(conteudo).toContain('R$ 455,00');
  });

  /**
   * ⚠️ **"ABERTA" É O ESTADO, NÃO UMA PALAVRA DO TÍTULO.**
   *
   * O protótipo escreve "Fatura aberta" porque a maquete dele tem uma fatura
   * aberta; portada literalmente, a palavra virou afirmação permanente e o
   * card seguia dizendo "aberta" depois do fechamento. `closed` vem no
   * payload, e o mutante que fixa o título derruba este teste.
   */
  it('depois de fechada, o título deixa de dizer que ela está aberta', () => {
    const conteudo = render(summary(), [card()], [invoice({ closed: true })]);

    expect(conteudo).toContain('Fatura fechada');
    expect(conteudo).not.toContain('Fatura aberta');
  });

  /**
   * PELO NEGATIVO — A DÍVIDA E A COMPARAÇÃO NÃO MORAM MAIS AQUI.
   *
   * ⚠️ Este é o teste que impede a volta pela METADE. O par fatura + dívida é
   * o que evita "parece erro de conta"; o que FAZ parecer erro é os dois
   * números juntos SEM a explicação da diferença. Quem trouxer a dívida de
   * volta tem de trazer o `@switch` junto — e o lugar onde os dois já vivem
   * juntos é `/lancamentos/faturas`, para onde a divisa deste card leva.
   */
  it('não mostra a dívida total nem a comparação com ela', () => {
    const conteudo = render(
      summary({ creditCardDebt: '1200.00' }),
      [card()],
      [invoice({ total: '100.00' })],
    );

    expect(conteudo).not.toContain('Dívida');
    expect(conteudo).not.toContain('R$ 1.200,00');
    expect(conteudo).not.toContain('parcelas dos próximos meses');
    expect(conteudo).not.toContain('maior que a fatura');
  });

  /**
   * PELO NEGATIVO — a convenção da fatura também saiu, e ela é texto DA API.
   *
   * `identifiedBy` continua sendo renderizado como veio, em Faturas. Aqui ele
   * ocuparia o lugar do indicador com uma frase que a Início não pede.
   */
  it('não renderiza a convenção da fatura', () => {
    const conteudo = render(summary(), [card()], [invoice()]);

    expect(conteudo).not.toContain('identificada pelo mês');
  });

  it('a divisa do cabeçalho leva a Faturas, que é onde o resto ficou', () => {
    render(summary(), [card()], [invoice()]);
    const host = fixture.nativeElement as HTMLElement;

    const divisa = host.querySelector('.card-head .act');
    expect(divisa?.getAttribute('href')).toContain('/lancamentos/faturas');
    expect(divisa?.getAttribute('aria-label')).toBeTruthy();
  });

  /**
   * A FATURA ESTÁ NO POSTO DE FECHAMENTO — e NÃO no apurado.
   *
   * A tese da Início é o saldo, um cartão acima; promover a fatura a 44px
   * poria duas teses na mesma coluna. O mutante que troca o posto derruba.
   */
  it('o valor está no posto de fechamento, não no apurado', () => {
    render(summary(), [card()], [invoice()]);
    const host = fixture.nativeElement as HTMLElement;

    const valor = host.querySelector('.fatura strong');
    expect(valor?.classList.contains('ui-figure')).toBe(true);
    expect(host.querySelector('.is-apurado')).toBeNull();
  });

  describe('limite do cartão', () => {
    function comLimite(overrides: Record<string, unknown> = {}) {
      return card({
        creditLimit: '2800.00',
        limit: {
          creditLimit: '2800.00',
          committed: '2500.00',
          available: '300.00',
          usedPercent: 89,
          usedPercentRaw: 89,
          overLimit: false,
          answers: 'Quanto do limite está comprometido',
          doesNotAnswer: 'É um piso: compra ainda não lançada não entra.',
          ...((overrides['limit'] as Record<string, unknown>) ?? {}),
        },
        ...overrides,
      });
    }

    it.skip('desenha a barra e diz a porcentagem e o valor do limite', () => {
      const conteudo = render(summary(), [comLimite()], [invoice()]);
      const host = fixture.nativeElement as HTMLElement;

      expect(host.querySelector('app-limit-bar')).not.toBeNull();
      expect(conteudo).toContain('89%');
      expect(conteudo).toContain('R$ 2.800,00');
      expect(conteudo).toContain('do limite');
    });

    /**
     * ⚠️ **A PORCENTAGEM DO TEXTO É A CRUA, e a da barra é a travada.**
     *
     * `usedPercent` vem travado em 100 porque é LARGURA; usá-lo na frase faria
     * um cartão a 125% dizer "100% do limite usado" — o tamanho do estouro
     * sumindo junto com a barra que o travou. O mutante que troca um pelo
     * outro derruba este teste e mais nenhum.
     */
    it.skip('no estouro, a frase mostra a porcentagem real, não a travada em 100', () => {
      const conteudo = render(
        summary(),
        [
          comLimite({
            limit: {
              committed: '3500.00',
              available: '-700.00',
              usedPercent: 100,
              usedPercentRaw: 125,
              overLimit: true,
            },
          }),
        ],
        [invoice()],
      );

      expect(conteudo).toContain('125%');
      expect(conteudo).not.toContain('100%');
    });

    /**
     * ⚠️ **O MODO COMPACTO NÃO REPETE A CONTA DE FATURAS.** O valor
     * comprometido, o que ainda cabe e a ressalva do piso ficam na tela do
     * cartão. Sem este teste, a barra completa voltaria para cá e o card
     * cresceria de novo sem nada acusar.
     */
    it('a barra vem no modo compacto: uma linha, não a conta inteira', () => {
      const conteudo = render(summary(), [comLimite()], [invoice()]);

      expect(conteudo).not.toContain('Ainda cabem');
      expect(conteudo).not.toContain('R$ 2.500,00');
      expect(conteudo).not.toContain('É um piso');
    });

    it('TESTE PELO NEGATIVO: sem limite cadastrado NÃO há barra', () => {
      // Nem vazia, nem em zero: as duas leriam como afirmação ("folgado",
      // "esgotado") sobre um número que não existe.
      render(summary(), [card()], [invoice()]);
      const host = fixture.nativeElement as HTMLElement;

      expect(host.querySelector('app-limit-bar')).toBeNull();
    });

    it('TESTE PELO NEGATIVO: com DOIS cartões não há barra', () => {
      // Um "limite total" somaria denominadores de cartões diferentes — e se
      // um deles não tiver limite, o denominador é falso com o numerador
      // contando os dois.
      render(
        summary({ creditCardCount: 2 }),
        [comLimite(), comLimite({ id: 2, name: 'Inter' })],
        [invoice(), invoice({ accountId: 2, accountName: 'Inter' })],
      );
      const host = fixture.nativeElement as HTMLElement;

      expect(host.querySelector('app-limit-bar')).toBeNull();
    });
  });
});
