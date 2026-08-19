import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { MonteCarloProjection } from '../../../core/models/projection.models';
import { MonteCarloComponent } from './monte-carlo.component';

/** Resposta real da produção, encurtada na série. */
const RESULT: MonteCarloProjection = {
  initialPatrimony: '10000.00',
  monthlyContribution: '500.00',
  expectedReturnRate: '8.00',
  volatility: '15.00',
  assumptions: {
    distribution: 'log-normal',
    monthlyMeanLogReturn: '0.006413',
    monthlyVolatility: '0.043301',
    scenarios: 1000,
    seed: 1897786969,
    note: 'Retorno esperado e volatilidade são inputs manuais nesta fase — não há histórico suficiente para estimá-los automaticamente.',
  },
  months: 120,
  series: [
    { month: 0, p10: '10000.00', p50: '10000.00', p90: '10000.00' },
    { month: 120, p10: '76038.98', p50: '114850.49', p90: '175018.32' },
  ],
  final: { p10: '76038.98', p50: '114850.49', p90: '175018.32' },
};

describe('MonteCarloComponent', () => {
  let fixture: ComponentFixture<MonteCarloComponent>;
  let http: HttpTestingController;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(MonteCarloComponent);
    http = TestBed.inject(HttpTestingController);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  function run(): void {
    element.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    http.expectOne((r) => r.url === `${environment.apiUrl}/projection/monte-carlo`).flush(RESULT);
    fixture.detectChanges();
  }

  function text(): string {
    return (element.textContent ?? '').replace(/ /g, ' ');
  }

  it('diz que retorno e volatilidade são informados pelo usuário', () => {
    const content = text();

    expect(content).toContain('Retorno anual que');
    expect(content).toContain('Volatilidade anual que');
    expect(content).toContain('informados por você');
    expect(content).toContain('não consulta histórico');
  });

  it('mostra as premissas ao lado do gráfico, não escondidas', () => {
    run();
    const content = text();

    expect(content).toContain('Premissas que você informou');
    expect(content).toContain('8.00% a.a.');
    expect(content).toContain('15.00% a.a.');
    expect(content).toContain('log-normal');
    expect(content).toContain('1000');
    // A explicação da própria API entra literal.
    expect(content).toContain('inputs manuais nesta fase');
  });

  it('apresenta a seed como identificação do sorteio, não como configuração', () => {
    run();
    const content = text();

    expect(content).toContain('Identificação deste sorteio');
    expect(content).toContain('1897786969');
    expect(content).toContain('não é uma configuração sua');
    expect(content).toContain('sorteia outras trajetórias');
  });

  it('nomeia os três cenários sem sugerir promessa nem meta', () => {
    run();
    const content = text();

    expect(content).toContain('Cenário otimista');
    expect(content).toContain('Não é meta');
    expect(content).toContain('Mediana das trajetórias');
    expect(content).toContain('Não é "o resultado provável"');
    expect(content).toContain('Cenário pessimista');
    expect(content).toContain('Não é um piso garantido');
  });

  it('exibe os valores finais de cada percentil vindos da API', () => {
    run();
    const content = text();

    expect(content).toContain('R$ 175.018,32');
    expect(content).toContain('R$ 114.850,49');
    expect(content).toContain('R$ 76.038,98');
  });

  it('envia os percentuais e o aporte como a API espera', () => {
    element.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));

    const request = http.expectOne((r) => r.url === `${environment.apiUrl}/projection/monte-carlo`);
    expect(request.request.params.get('monthlyContribution')).toBe('500');
    expect(request.request.params.get('expectedReturnRate')).toBe('8');
    expect(request.request.params.get('volatility')).toBe('15');
    expect(request.request.params.get('months')).toBe('120');
    expect(request.request.params.get('scenarios')).toBe('1000');
    request.flush(RESULT);
  });
});
