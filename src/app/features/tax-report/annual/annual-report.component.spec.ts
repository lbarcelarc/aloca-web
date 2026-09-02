import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import {
  AnnualClassSummary,
  AnnualTaxReport,
  MonthlyTaxReport,
} from '../../../core/models/tax.models';
import { AnnualReportComponent, situacaoDoMes } from './annual-report.component';
import { figurasSemIdioma, figurasSobrescritas } from '../../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../../shared/testing/card-guard';
import { assertIconesDecorativos } from '../../../shared/testing/icon-guard';

/**
 * ⚠️ ESTE COMPONENTE NÃO TINHA SPEC NENHUM, e é por isso que ele desenhava o
 * próprio cartão — borda, fundo e raio no `.scss`, com `border-radius: 12px`
 * escrito à mão. O `card-guard` roda sobre DOM RENDERIZADO, dentro do helper
 * de render de cada spec: sem spec, ele não olhava para cá e voltava verde.
 *
 * É a mesma forma que já falhou seis vezes neste projeto — a varredura mede o
 * próprio alcance, não o código. A diferença é que aqui o alcance era zero.
 */
function classe(overrides: Partial<AnnualClassSummary> = {}): AnnualClassSummary {
  return {
    totalSold: '0.00',
    totalGrossResult: '0.00',
    totalTaxDue: '0.00',
    lossCarriedRemainingEndOfYear: '0.00',
    ...overrides,
  };
}

function mes(n: number, overrides: Partial<MonthlyTaxReport> = {}): MonthlyTaxReport {
  return {
    year: 2026,
    month: n,
    referenceMonth: `2026-${String(n).padStart(2, '0')}-01`,
    stocks: { swing: null, day: null },
    crypto: null,
    fixedIncome: { redemptions: [] },
    totalTaxDueViaDarf: '0.00',
    totalIrWithheldAtSource: '0.00',
    totalIofWithheld: '0.00',
    darfDueDate: `2026-${String(n + 1).padStart(2, '0')}-30`,
    ...overrides,
  };
}

const APURACAO = {
  totalSold: '45000.00',
  grossResult: '7000.00',
  isExempt: false,
  lossCarriedForward: '0.00',
  taxableGain: '7000.00',
  taxDue: '1050.00',
  lossCarriedToNextMonth: '0.00',
};

function anual(overrides: Partial<AnnualTaxReport> = {}): AnnualTaxReport {
  return {
    year: 2026,
    stocks: { swing: classe(), day: classe() },
    crypto: classe(),
    fixedIncome: {
      redemptionCount: 0,
      totalPrincipalRedeemed: '0.00',
      totalGrossYield: '0.00',
      totalIofWithheld: '0.00',
      totalIrWithheld: '0.00',
      totalNetReceived: '0.00',
    },
    totalTaxDueViaDarf: '0.00',
    totalIrWithheldAtSource: '0.00',
    months: [mes(1)],
    ...overrides,
  };
}

describe('AnnualReportComponent', () => {
  let fixture: ComponentFixture<AnnualReportComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(AnnualReportComponent);
    fixture.componentRef.setInput('year', 2026);
    http = TestBed.inject(HttpTestingController);
  });

  function render(data: AnnualTaxReport): HTMLElement {
    fixture.detectChanges();
    http.expectOne((r) => r.url === `${environment.apiUrl}/tax/report/annual`).flush(data);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    // As guardas em TODA renderização deste arquivo — é o que faltava aqui.
    expect(figurasSemIdioma(raiz)).toEqual([]);
    expect(figurasSobrescritas(raiz)).toEqual([]);
    expect(superficiesForaDoCartao(raiz)).toEqual([]);
    assertIconesDecorativos(raiz);
    return raiz;
  }

  const texto = (el: HTMLElement) => (el.textContent ?? '').replace(/ /g, ' ');

  it('devido e retido são duas tiles distintas, e não somam', () => {
    const el = render(anual({ totalTaxDueViaDarf: '1050.00', totalIrWithheldAtSource: '312.40' }));

    expect(texto(el)).toContain('A pagar no ano, via DARF');
    expect(texto(el)).toContain('Retido na fonte no ano');
    expect(texto(el)).toContain('1.050,00');
    expect(texto(el)).toContain('312,40');
    // 1050 + 312,40 = 1362,40 não pode existir em lugar nenhum.
    expect(texto(el)).not.toContain('1.362,40');
  });

  it('OS TRÊS EIXOS TÊM LINHA PRÓPRIA, e não há linha de total', () => {
    // Swing, day trade e cripto não se compensam entre si.
    const el = render(anual());
    const linhas = Array.from(el.querySelectorAll('tbody tr')).map((tr) => tr.textContent ?? '');

    expect(linhas.some((l) => l.includes('swing trade'))).toBe(true);
    expect(linhas.some((l) => l.includes('day trade'))).toBe(true);
    expect(linhas.some((l) => l.includes('Cripto'))).toBe(true);
    expect(texto(el)).not.toContain('Total geral');
  });

  it('O PREJUÍZO A COMPENSAR É POR EIXO, nunca uma cifra só', () => {
    // Três saldos que não se compensam entre si: ou mostra os três, ou não
    // mostra. A soma (100 + 200 + 300 = 600) não pode aparecer.
    const el = render(
      anual({
        stocks: {
          swing: classe({ lossCarriedRemainingEndOfYear: '100.00' }),
          day: classe({ lossCarriedRemainingEndOfYear: '200.00' }),
        },
        crypto: classe({ lossCarriedRemainingEndOfYear: '300.00' }),
      }),
    );

    expect(texto(el)).toContain('100,00');
    expect(texto(el)).toContain('200,00');
    expect(texto(el)).toContain('300,00');
    expect(texto(el)).not.toContain('600,00');
  });

  it('o IOF aparece e fica fora dos totais de IR', () => {
    const el = render(
      anual({
        fixedIncome: {
          redemptionCount: 2,
          totalPrincipalRedeemed: '10000.00',
          totalGrossYield: '1046.22',
          totalIofWithheld: '12.30',
          totalIrWithheld: '156.93',
          totalNetReceived: '10877.00',
        },
      }),
    );

    expect(texto(el)).toContain('12,30');
    expect(texto(el)).toContain('O IOF não é imposto de renda');
  });

  it('a lista mês a mês vive DENTRO do modo ano, com vencimento do DARF', () => {
    const el = render(
      anual({
        months: [mes(1, { stocks: { swing: APURACAO, day: null }, totalTaxDueViaDarf: '1050.00' })],
      }),
    );

    expect(texto(el)).toContain('Mês a mês');
    expect(texto(el)).toContain('30/02/2026');
  });

  it('o link do mês NÃO leva `year` — é a ausência dele que volta ao modo mês', () => {
    const el = render(anual());
    const link = el.querySelector('tbody a') as HTMLAnchorElement;

    expect(link.getAttribute('href')).toContain('month=2026-01');
    expect(link.getAttribute('href')).not.toContain('year=');
  });
});

/**
 * O SELO DE SITUAÇÃO — a única contribuição do protótipo que sobreviveu aqui.
 *
 * O protótipo desenha quatro rótulos por mês: isento, tributado, prejuízo e
 * sem apuração. Os quatro são deriváveis sem o front decidir regra fiscal
 * (`isExempt` é veredito da API, "prejuízo" é o sinal de `grossResult`), MAS
 * eles existem POR APURAÇÃO, e um mês tem até três delas que não se compensam.
 * Um selo só teria que escolher uma — e aí o front decide o que a apuração
 * mantém separado.
 *
 * Por isso o selo usa exclusivamente campos que a API agrega POR MÊS.
 */
describe('situacaoDoMes', () => {
  it('sem movimento em eixo nenhum: sem apuração', () => {
    expect(situacaoDoMes(mes(5))).toBe('SEM_APURACAO');
  });

  it('imposto devido: a pagar', () => {
    expect(
      situacaoDoMes(
        mes(1, { stocks: { swing: APURACAO, day: null }, totalTaxDueViaDarf: '1050.00' }),
      ),
    ).toBe('A_PAGAR');
  });

  it('nada devido mas houve retenção: retido na fonte', () => {
    expect(
      situacaoDoMes(
        mes(2, {
          fixedIncome: {
            redemptions: [{ applicationId: 1 } as never],
          },
          totalIrWithheldAtSource: '156.93',
        }),
      ),
    ).toBe('RETIDO');
  });

  it('houve venda e não houve imposto de natureza nenhuma: sem imposto', () => {
    expect(
      situacaoDoMes(
        mes(3, { stocks: { swing: { ...APURACAO, taxDue: '0.00', isExempt: true }, day: null } }),
      ),
    ).toBe('SEM_IMPOSTO');
  });

  it('NÃO CLASSIFICA POR EIXO: um mês misto continua com um estado só, e é o agregado', () => {
    // Swing isento + cripto tributado. O protótipo teria que escolher entre
    // "isento" e "tributado"; aqui o estado é o do mês, que a API agrega.
    const misto = mes(4, {
      stocks: { swing: { ...APURACAO, isExempt: true, taxDue: '0.00' }, day: null },
      crypto: APURACAO,
      totalTaxDueViaDarf: '1050.00',
    });

    expect(situacaoDoMes(misto)).toBe('A_PAGAR');
  });

  it('zero com casas decimais não conta como imposto', () => {
    // `hasValue` olha por dígito diferente de zero: "0.00" é ausência.
    expect(situacaoDoMes(mes(6, { stocks: { swing: APURACAO, day: null } }))).toBe('SEM_IMPOSTO');
  });
});
