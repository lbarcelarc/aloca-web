import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { DashboardStore } from '../dashboard.store';
import { InsightBlockComponent } from './insight-block.component';

describe('InsightBlockComponent', () => {
  let fixture: ComponentFixture<InsightBlockComponent>;
  let http: HttpTestingController;
  let store: DashboardStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [DashboardStore, provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(DashboardStore);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(InsightBlockComponent);
  });

  function load(body: Record<string, unknown>): HTMLElement {
    store.loadSummary();
    http.expectOne(`${environment.apiUrl}/ai-insights/summary`).flush(body);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('marca o texto como gerado por IA', () => {
    const element = load({
      data: {},
      insight: 'Seu patrimônio total é de R$19.163,46.',
      generatedAt: '2026-08-19T00:18:22.106Z',
    });
    const content = element.textContent ?? '';

    expect(content).toContain('gerado por IA');
    expect(content).toContain('Seu patrimônio total é de R$19.163,46.');
    expect(content).toContain('Gerado em 19/08/2026 às 00:18');
  });

  it('diz que o texto interpreta os números da tela, e não é conselho', () => {
    const content = load({ data: {}, insight: 'texto' }).textContent ?? '';

    expect(content).toContain('mesmos números que você já viu acima');
    expect(content).toContain('não traz informação nova');
    expect(content).toContain('não consulta o mercado');
    expect(content).toContain('não é recomendação de investimento');
  });

  it('some inteiro quando o LLM não devolveu texto', () => {
    // A API responde os números sem `insight` quando a geração falha: o resto
    // do dashboard continua de pé e este bloco simplesmente não aparece.
    const element = load({ data: { totalPatrimony: '100.00' } });

    expect(element.querySelector('section')).toBeNull();
    expect((element.textContent ?? '').trim()).toBe('');
  });

  it('some também quando o texto vem vazio', () => {
    const element = load({ data: {}, insight: '   ' });

    expect(element.querySelector('section')).toBeNull();
  });
});
