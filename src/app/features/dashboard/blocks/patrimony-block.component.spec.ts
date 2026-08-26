import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { PatrimonyBlockComponent } from './patrimony-block.component';
import { DashboardStore } from '../dashboard.store';

const WARNING =
  'Uma aplicação indexada ao CDI não pôde ser apurada até hoje: a série está publicada até ' +
  '2026-08-21. O patrimônio abaixo está apurado só até essa data.';

/**
 * O aviso de cobertura é `null` na maioria das respostas — e quando vem, ele é
 * a única coisa que impede o total de ser lido como definitivo. Teste que lê o
 * DOM: signal existir não prova que a tela mostra.
 */
describe('PatrimonyBlockComponent', () => {
  let fixture: ComponentFixture<PatrimonyBlockComponent>;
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
    fixture = TestBed.createComponent(PatrimonyBlockComponent);
  });

  function load(fixedIncomeCoverageWarning: string | null): HTMLElement {
    store.loadSummary();
    http.expectOne(`${environment.apiUrl}/dashboard/summary`).flush({
      totalPatrimony: '19163.46',
      compositionByClass: [{ assetClass: 'RENDA_FIXA', value: '19163.46', percentage: '100.00' }],
      taxLastMonth: null,
      fixedIncomeCoverageWarning,
      generatedAt: '2026-08-26T12:00:00.000Z',
    });
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function text(element: HTMLElement): string {
    return (element.textContent ?? '').replace(/\u00a0/g, ' ');
  }

  it('exibe o aviso de cobertura como veio, junto do total', () => {
    const element = load(WARNING);

    expect(text(element)).toContain('R$ 19.163,46');
    expect(text(element)).toContain('publicada até 2026-08-21');
    expect(element.querySelector('.coverage')).not.toBeNull();
  });

  it('não inventa aviso quando não há nada a avisar', () => {
    const element = load(null);

    expect(text(element)).toContain('R$ 19.163,46');
    expect(element.querySelector('.coverage')).toBeNull();
  });
});
