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

  function element(): HTMLElement {
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  /** Clica no botão do bloco e responde à chamada que ele dispara. */
  function generate(body: Record<string, unknown> | 'error'): HTMLElement {
    const button = element().querySelector('button');
    button?.dispatchEvent(new Event('click'));
    fixture.detectChanges();

    const request = http.expectOne((r) => r.url === `${environment.apiUrl}/ai-insights/summary`);
    if (body === 'error') {
      request.error(new ProgressEvent('error'), { status: 500, statusText: 'erro' });
    } else {
      request.flush(body);
      // O store recarrega os números depois de gerar — ver DashboardStore.
      http.expectOne(`${environment.apiUrl}/dashboard/summary`).flush({});
    }
    return element();
  }

  it('não gasta chamada de LLM sem alguém pedir', () => {
    // O dashboard abre com os números; o texto custa uma geração e só sai
    // por clique. A verificação é a ausência de qualquer requisição.
    const content = element().textContent ?? '';

    expect(content).toContain('Gerar leitura do meu momento');
    http.expectNone((r) => r.url === `${environment.apiUrl}/ai-insights/summary`);
  });

  it('pede o texto explicitamente à API, que por padrão não o gera', () => {
    element().querySelector('button')?.dispatchEvent(new Event('click'));
    fixture.detectChanges();

    const request = http.expectOne((r) => r.url === `${environment.apiUrl}/ai-insights/summary`);
    expect(request.request.params.get('includeInsight')).toBe('true');
    request.flush({ data: {}, insight: 'texto' });
    // Gerar o texto recarrega os números da fonte deles, não da resposta acima.
    http.expectOne(`${environment.apiUrl}/dashboard/summary`).flush({});
  });

  it('marca o texto como gerado por IA', () => {
    const content =
      generate({
        data: {},
        insight: 'Seu patrimônio total é de R$19.163,46.',
        generatedAt: '2026-08-19T00:18:22.106Z',
      }).textContent ?? '';

    expect(content).toContain('gerado por IA');
    expect(content).toContain('Seu patrimônio total é de R$19.163,46.');
    expect(content).toContain('Gerado em 19/08/2026 às 00:18');
  });

  it('diz que o texto interpreta os números da tela, e não é conselho', () => {
    // O aviso existe antes mesmo de gerar: é o que a pessoa lê para decidir.
    const before = element().textContent ?? '';
    const after = generate({ data: {}, insight: 'texto' }).textContent ?? '';

    for (const content of [before, after]) {
      expect(content).toContain('mesmos números que você já viu acima');
      expect(content).toContain('não traz informação nova');
      expect(content).toContain('não consulta o mercado');
      expect(content).toContain('não é recomendação de investimento');
    }
  });

  it('não inventa texto quando o LLM não devolveu nada', () => {
    // A API responde os números sem `insight` quando a geração falha por
    // dentro. Antes o bloco sumia; agora ele diz o que houve e oferece de novo.
    const content = generate({ data: { totalPatrimony: '100.00' } }).textContent ?? '';

    expect(content).toContain('não devolveu texto');
    expect(content).toContain('Tentar de novo');
  });

  it('trata texto vazio como resposta sem texto', () => {
    const content = generate({ data: {}, insight: '   ' }).textContent ?? '';

    expect(content).toContain('não devolveu texto');
  });

  it('falha na geração não contamina os números da tela', () => {
    const content = generate('error').textContent ?? '';

    expect(content).toContain('Não foi possível gerar a leitura agora');
    expect(content).toContain('Os números acima não dependem dela');
  });

  it('permite gerar de novo depois de um texto pronto', () => {
    const element = generate({ data: {}, insight: 'primeira leitura' });
    const again = [...element.querySelectorAll('button')].find((button) =>
      (button.textContent ?? '').includes('Gerar de novo'),
    );

    expect(again).toBeTruthy();
  });
});
