import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { MonthlyTaxReport, TaxAssessment } from '../../../core/models/tax.models';
import { MonthlyReportComponent } from './monthly-report.component';
import { figurasSemIdioma, figurasSobrescritas } from '../../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../../shared/testing/card-guard';
import { assertIconesDecorativos } from '../../../shared/testing/icon-guard';

function assessment(overrides: Partial<TaxAssessment> = {}): TaxAssessment {
  return {
    totalSold: '45000.00',
    grossResult: '7000.00',
    isExempt: false,
    lossCarriedForward: '0.00',
    taxableGain: '7000.00',
    taxDue: '1050.00',
    lossCarriedToNextMonth: '0.00',
    ...overrides,
  };
}

function report(overrides: Partial<MonthlyTaxReport> = {}): MonthlyTaxReport {
  return {
    year: 2026,
    month: 3,
    referenceMonth: '2026-03-01',
    stocks: { swing: null, day: null },
    crypto: null,
    fixedIncome: { redemptions: [] },
    totalTaxDueViaDarf: '0.00',
    totalIrWithheldAtSource: '0.00',
    totalIofWithheld: '0.00',
    darfDueDate: '2026-04-30',
    ...overrides,
  };
}

describe('MonthlyReportComponent', () => {
  let fixture: ComponentFixture<MonthlyReportComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(MonthlyReportComponent);
    // O mês vem por input desde que o Fiscal virou uma tela só: o seletor é
    // da tela, e este componente só apura e mostra.
    fixture.componentRef.setInput('month', '2026-03');
    http = TestBed.inject(HttpTestingController);
  });

  function render(data: MonthlyTaxReport): HTMLElement {
    fixture.detectChanges();
    http.expectOne((r) => r.url === `${environment.apiUrl}/tax/report/monthly`).flush(data);
    http.match(`${environment.apiUrl}/custodians`).forEach((r) => r.flush([]));
    fixture.detectChanges();
    // A GUARDA DO POSTO, em toda renderização deste arquivo.
    expect(figurasSemIdioma(fixture.nativeElement as HTMLElement)).toEqual([]);
    expect(figurasSobrescritas(fixture.nativeElement as HTMLElement)).toEqual([]);
    expect(superficiesForaDoCartao(fixture.nativeElement as HTMLElement)).toEqual([]);
    assertIconesDecorativos(fixture.nativeElement as HTMLElement);
    return fixture.nativeElement as HTMLElement;
  }

  /** O `Intl` separa "R$" do número com espaço não-quebrável. */
  function text(element: HTMLElement): string {
    return (element.textContent ?? '').replace(/\u00a0/g, ' ');
  }

  it('separa o que é para pagar do que já foi retido', () => {
    const element = render(
      report({
        stocks: { swing: assessment(), day: null },
        totalTaxDueViaDarf: '1050.00',
        totalIrWithheldAtSource: '326.52',
      }),
    );
    const content = text(element);

    expect(content).toContain('Você precisa pagar');
    expect(content).toContain('R$ 1.050,00');
    expect(content).toContain('Já retido na fonte');
    expect(content).toContain('R$ 326,52');
    // Nunca um total somando as duas naturezas (1050 + 326,52 = 1376,52).
    expect(content).not.toContain('R$ 1.376,52');
  });

  /**
   * O REALCE É DO CARTÃO, NÃO DO LADRILHO.
   *
   * Antes desta rodada o "você precisa pagar" desenhava borda e fundo
   * próprios, que é o que fazia existir um segundo cartão no app. Agora ele
   * pede `tone="primary"` à superfície compartilhada — e este é o único
   * caminho da rodada que a passada de tela NÃO exercitou, porque exigiria uma
   * venda acima da isenção mensal de R$ 20 mil na conta real.
   */
  it('com DARF a pagar, o cartão pede o realce à superfície compartilhada', () => {
    const element = render(report({ totalTaxDueViaDarf: '1050.00' }));

    expect(element.querySelector('.ui-card.is-primary')).not.toBeNull();
  });

  it('TESTE PELO NEGATIVO: sem DARF, nenhum cartão pede realce', () => {
    const element = render(report({ totalTaxDueViaDarf: '0.00' }));

    expect(element.querySelector('.ui-card.is-primary')).toBeNull();
  });

  it('avisa que o sistema não registra o pagamento do DARF', () => {
    const element = render(report({ totalTaxDueViaDarf: '1050.00' }));

    expect(text(element)).toContain('O sistema não registra pagamentos');
    expect(text(element)).toContain('continua aparecendo mesmo depois de você pagar');
  });

  it('explica por que o mês isento não tem imposto', () => {
    const element = render(
      report({
        stocks: {
          swing: assessment({
            totalSold: '4500.00',
            grossResult: '700.00',
            isExempt: true,
            taxableGain: '0.00',
            taxDue: '0.00',
          }),
          day: null,
        },
      }),
    );
    const content = text(element);

    expect(content).toContain('Isento');
    expect(content).toContain('abaixo do limite mensal de isenção');
    expect(content).toContain('R$ 20 mil');
  });

  it('mostra swing e day trade separados, dizendo que não se compensam', () => {
    const element = render(
      report({
        stocks: {
          swing: assessment(),
          day: assessment({
            totalSold: '21500.00',
            grossResult: '1500.00',
            taxableGain: '1500.00',
            taxDue: '300.00',
          }),
        },
        totalTaxDueViaDarf: '1350.00',
      }),
    );
    const content = text(element);

    expect(content).toContain('Swing trade');
    expect(content).toContain('Day trade');
    expect(content).toContain('não se compensam');
    expect(content).toContain('prejuízo de um não abate lucro do outro');
  });

  it('explica o destino do prejuízo do mês', () => {
    const element = render(
      report({
        stocks: {
          swing: assessment({
            grossResult: '-20000.00',
            taxableGain: '0.00',
            taxDue: '0.00',
            lossCarriedToNextMonth: '20000.00',
          }),
          day: null,
        },
      }),
    );

    expect(text(element)).toContain('abate lucros futuros da mesma modalidade');
  });

  it('mantém o IOF fora dos totais de imposto de renda', () => {
    const element = render(
      report({
        fixedIncome: {
          redemptions: [
            {
              applicationId: 1,
              paperType: 'CDB',
              custodianId: 2,
              principal: '10000.00',
              applicationDate: '2026-08-01',
              redemptionDate: '2026-08-20',
              grossYield: '88.51',
              iofWithheld: '49.57',
              irWithheld: '8.76',
              netRedemptionValue: '10030.18',
            },
          ],
        },
        totalIrWithheldAtSource: '8.76',
        totalIofWithheld: '49.57',
      }),
    );
    const content = text(element);

    expect(content).toContain('não é imposto de renda');
    // O IOF não entra em nenhuma das duas tiles.
    expect(content).toContain('Já retido na fonte');
    expect(content).not.toContain('R$ 58,33'); // 8,76 + 49,57
  });

  it('diz que não houve movimento, em vez de mostrar zeros soltos', () => {
    const content = text(render(report()));

    expect(content).toContain('Nenhuma venda de ações ou BDR neste mês');
    expect(content).toContain('Nenhuma venda de cripto neste mês');
    expect(content).toContain('Nenhum resgate neste mês');
    expect(content).toContain('Nada a pagar neste mês');
  });

  /**
   * O MÊS MISTO — a mesma armadilha dos quatro rótulos, do outro lado.
   *
   * `lossCarriedToNextMonth` é POR APURAÇÃO, e um mês pode ter os três. Somar
   * prometeria um abatimento que não existe: prejuízo de swing não abate lucro
   * de cripto. O card mostra uma linha por eixo e nenhum total.
   */
  it('lista o prejuízo a compensar POR EIXO, e não soma os três', () => {
    const element = render(
      report({
        stocks: {
          swing: assessment({ grossResult: '-1000.00', lossCarriedToNextMonth: '1000.00' }),
          day: assessment({ grossResult: '-200.00', lossCarriedToNextMonth: '200.00' }),
        },
        crypto: assessment({ grossResult: '-45.00', lossCarriedToNextMonth: '45.00' }),
      }),
    );

    const linhas = Array.from(element.querySelectorAll('.prejuizos li')).map((li) =>
      (li.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
    expect(linhas).toHaveLength(3);
    expect(linhas[0]).toContain('Swing trade');
    expect(linhas[1]).toContain('Day trade');
    expect(linhas[2]).toContain('Cripto');

    // O total que a soma daria — 1.245,00 — não pode existir na tela.
    const texto = (element.textContent ?? '').replace(/\s+/g, ' ');
    expect(texto).not.toContain('1.245');
  });

  /** Sem prejuízo acumulado, o card não existe — não é card vazio. */
  it('não desenha o card quando não há prejuízo a compensar', () => {
    const element = render(report({ stocks: { swing: assessment(), day: null }, crypto: null }));
    expect(element.querySelector('.prejuizos')).toBeNull();
  });
});
