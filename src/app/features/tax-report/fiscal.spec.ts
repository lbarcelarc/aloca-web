import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { FiscalComponent } from './fiscal.component';
import { figurasSemIdioma, figurasSobrescritas } from '../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../shared/testing/card-guard';

/**
 * A CASCA DO FISCAL — o alternador Mês/Ano e o exportar.
 *
 * O relatório em si tem spec próprio (mensal e anual); o que faltava era a
 * casca, que é quem carrega o alternador e o estado na query string.
 */
describe('FiscalComponent', () => {
  let fixture: ComponentFixture<FiscalComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(FiscalComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    // A casca renderiza o relatório do MÊS por padrão; devolver `{}` quebrava
    // o filho com `TypeError` — o `flush` precisa da forma real.
    http
      .match((r) => r.url === `${environment.apiUrl}/tax/report/monthly`)
      .forEach((r) =>
        r.flush({
          year: 2026,
          month: 8,
          referenceMonth: '2026-08-01',
          stocks: { swing: null, day: null },
          crypto: null,
          fixedIncome: { redemptions: [] },
          totalTaxDueViaDarf: '0.00',
          totalIrWithheldAtSource: '0.00',
          totalIofWithheld: '0.00',
          darfDueDate: '2026-09-30',
        }),
      );
    http.match(() => true).forEach((r) => r.flush([]));
    fixture.detectChanges();
  });

  const raiz = () => fixture.nativeElement as HTMLElement;
  const texto = () => (raiz().textContent ?? '').replace(/ /g, ' ');

  it('O ALTERNADOR MÊS/ANO EXISTE, e não são duas telas', () => {
    // Mês e ano são o mesmo recorte visto de longe ou de perto.
    const opcoes = Array.from(raiz().querySelectorAll('.mode-option')).map((b) =>
      (b.textContent ?? '').trim(),
    );
    expect(opcoes).toEqual(['Mês', 'Ano']);
  });

  it('diz que o relatório é estimativa, não declaração', () => {
    expect(texto()).toContain('não substitui a apuração oficial');
  });

  it('passa nas guardas de superfície e de figura', () => {
    expect({
      semIdioma: figurasSemIdioma(raiz()),
      sobrescritas: figurasSobrescritas(raiz()),
      foraDoCartao: superficiesForaDoCartao(raiz()),
    }).toEqual({ semIdioma: [], sobrescritas: [], foraDoCartao: [] });
  });
});
