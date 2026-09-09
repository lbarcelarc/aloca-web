import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { CompoundProjection } from '../../../core/models/projection.models';
import { CompoundComponent } from './compound.component';
import { figurasSemIdioma, figurasSobrescritas } from '../../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../../shared/testing/card-guard';

/**
 * ⚠️ A PROJEÇÃO NÃO TINHA SPEC. Ela renderiza dinheiro e constrói três
 * superfícies próprias, e nenhuma guarda passava por aqui.
 */
function projecao(overrides: Partial<CompoundProjection> = {}): CompoundProjection {
  return {
    initialPatrimony: '62340.18',
    initialPatrimonyBasis: 'MARKET',
    initialPatrimonyComposition: {
      pricedPositions: 3,
      positionsAtCost: 0,
      fixedIncome: 'MODEL',
      oldestPriceAsOf: '2026-08-14',
      answers: 'Quanto vale o que você investiu.',
      doesNotAnswer: 'Não responde quanto você tem em conta.',
    },
    monthlyContribution: '500.00',
    annualReturnRate: '8.0000',
    effectiveMonthlyRate: '0.006434',
    months: 120,
    series: [
      {
        month: 1,
        totalPatrimony: '63241.00',
        contributedAccumulated: '500.00',
        yieldAccumulated: '400.82',
      },
      {
        month: 120,
        totalPatrimony: '246700.00',
        contributedAccumulated: '60000.00',
        yieldAccumulated: '124359.82',
      },
    ],
    finalTotalPatrimony: '246700.00',
    finalContributedAccumulated: '60000.00',
    finalYieldAccumulated: '124359.82',
    ...overrides,
  };
}

describe('CompoundComponent', () => {
  let fixture: ComponentFixture<CompoundComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(CompoundComponent);
    http = TestBed.inject(HttpTestingController);
  });

  function render(data: CompoundProjection = projecao()): HTMLElement {
    fixture.detectChanges();
    (fixture.componentInstance as unknown as { run(): void }).run();
    fixture.detectChanges();
    http
      .match((r) => r.url === `${environment.apiUrl}/projection/simulate`)
      .forEach((r) => r.flush(data));
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    // As três juntas: em sequência, a primeira que falha mascara as outras.
    expect({
      semIdioma: figurasSemIdioma(raiz),
      sobrescritas: figurasSobrescritas(raiz),
      foraDoCartao: superficiesForaDoCartao(raiz),
    }).toEqual({ semIdioma: [], sobrescritas: [], foraDoCartao: [] });
    return raiz;
  }

  const texto = (el: HTMLElement) => (el.textContent ?? '').replace(/ /g, ' ');

  it('mostra o total ao fim e as duas partes que o compõem', () => {
    const el = render();

    expect(texto(el)).toContain('246.700,00');
    expect(texto(el)).toContain('60.000,00');
    expect(texto(el)).toContain('124.359,82');
  });

  it('A PREMISSA FICA VISÍVEL AO LADO DO RESULTADO, nunca escondida atrás da curva', () => {
    const el = render();

    expect(texto(el)).toContain('8');
    // A taxa mensal equivalente sai com VÍRGULA, e com as 6 casas do
    // contrato: aparar para 2 mostraria "0,01" e esconderia o número.
    expect(texto(el)).toContain('0,006434');
    expect(texto(el)).not.toContain('0.006434');
    // E o retorno anual perde os zeros à direita: "8%", não "8.00%".
    expect(texto(el)).toContain('8%');
    expect(texto(el)).not.toContain('8.00%');
  });

  it('NÃO CITA FEATURE REMOVIDA: o Monte Carlo saiu no Bloco 1', () => {
    // Mandar usar uma tela que não existe é pior que não sugerir nada.
    expect(texto(render())).not.toContain('Monte Carlo');
  });
});
