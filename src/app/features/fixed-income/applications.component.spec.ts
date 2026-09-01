import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import {
  FixedIncomeApplication,
  RedemptionSimulation,
} from '../../core/models/fixed-income.models';
import { ApplicationsComponent } from './applications.component';
import { figurasSemIdioma, figurasSobrescritas } from '../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../shared/testing/card-guard';

const APPLICATIONS_URL = `${environment.apiUrl}/fixed-income/applications`;

function application(overrides: Partial<FixedIncomeApplication> = {}): FixedIncomeApplication {
  return {
    id: 1,
    custodianId: 2,
    paperType: 'CDB',
    indexType: 'CDI',
    rateMode: 'RESOLVED',
    contractedRate: '13.6500',
    indexPercentage: null,
    principal: '10000.00',
    applicationDate: '2026-01-05',
    status: 'ATIVA',
    redemptionDate: null,
    grossRedemptionValue: null,
    iofWithheld: null,
    irWithheld: null,
    netRedemptionValue: null,
    ...overrides,
  };
}

/** CDB a 115% do CDI: sem taxa efetiva nenhuma, e é isso a armadilha. */
const INDEXED = application({
  id: 3,
  rateMode: 'INDEXED',
  contractedRate: null,
  indexPercentage: '115.0000',
});

function simulation(overrides: Partial<RedemptionSimulation> = {}): RedemptionSimulation {
  return {
    daysElapsed: 233,
    businessDays: 158,
    grossYield: '900.00',
    grossValue: '10900.00',
    iofRate: '0.00',
    iofWithheld: '0.00',
    irRate: '20.00',
    irWithheld: '180.00',
    netValue: '10720.00',
    coverage: null,
    ...overrides,
  };
}

/**
 * AS GUARDAS, LIGADAS NESTA RODADA. Este spec existia e não as chamava — o
 * `card-guard` e o `figure-guard` só valem onde rodam, e é o helper de render
 * de cada spec que os roda.
 */
function guardas(raiz: HTMLElement): void {
  expect({
    semIdioma: figurasSemIdioma(raiz),
    sobrescritas: figurasSobrescritas(raiz),
    foraDoCartao: superficiesForaDoCartao(raiz),
  }).toEqual({ semIdioma: [], sobrescritas: [], foraDoCartao: [] });
}

describe('ApplicationsComponent', () => {
  let fixture: ComponentFixture<ApplicationsComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ApplicationsComponent);
  });

  function load(
    applications: FixedIncomeApplication[],
    simulations: Record<string, RedemptionSimulation> = {},
  ): HTMLElement {
    fixture.detectChanges();
    http
      .match((request) => request.url === `${environment.apiUrl}/custodians`)
      .forEach((request) => request.flush([{ id: 2, name: 'Corretora Teste' }]));
    http.expectOne(APPLICATIONS_URL).flush(applications);
    fixture.detectChanges();

    for (const app of applications.filter((a) => a.status === 'ATIVA')) {
      http
        .expectOne(`${APPLICATIONS_URL}/${app.id}/simulate-redemption`)
        .flush(simulations[app.id] ?? simulation());
    }
    fixture.detectChanges();
    guardas(fixture.nativeElement as HTMLElement);
    return fixture.nativeElement as HTMLElement;
  }

  function text(element: HTMLElement): string {
    return (element.textContent ?? '').replace(/ /g, ' ');
  }

  /**
   * `contractedRate` chega NULO em papel indexado, e a listagem não pode
   * assumir que sempre há taxa efetiva: imprimi-lo direto daria "—" na coluna
   * de taxa de toda aplicação de CDI.
   */
  it('escreve papel indexado como percentual do CDI, nunca como taxa ao ano', () => {
    const element = load([INDEXED]);
    const content = text(element);

    expect(content).toContain('115% do CDI');
    expect(content).not.toContain('115% a.a.');
    expect(content).not.toContain('—%');
  });

  it('escreve papel de taxa resolvida com o "a.a." explícito', () => {
    const element = load([application()]);

    // Sem o "a.a." os dois números voltam a ser indistinguíveis na tela.
    expect(text(element)).toContain('13,65% a.a.');
  });

  it('não repete o indexador embaixo da frase que já o nomeia', () => {
    const element = load([INDEXED]);
    const cells = [...element.querySelectorAll('tbody td')].map((cell) => cell.textContent ?? '');
    const rateCell = cells.find((cell) => cell.includes('115% do CDI'))!;

    expect(rateCell).not.toMatch(/CDI[\s\S]*CDI/);
  });

  it('marca o valor de hoje como parcial e traz a nota da API junto dele', () => {
    const element = load([INDEXED], {
      '3': simulation({
        coverage: {
          indexType: 'CDI',
          from: '2026-01-05',
          through: '2026-08-25',
          coveredThrough: '2026-08-21',
          complete: false,
          businessDays: 156,
          source: 'BCB_SGS_12',
          note: 'Série publicada até 2026-08-21 — faltam dias até 2026-08-25.',
        },
      }),
    });
    const content = text(element);

    expect(content).toContain('R$ 10.900,00');
    expect(content).toContain('Parcial');
    expect(content).toContain('faltam dias até 2026-08-25');
  });

  it('não marca nada como parcial quando a série cobre o período', () => {
    const element = load([INDEXED]);

    expect(element.querySelector('.partial')).toBeNull();
  });

  /** Não há PATCH de aplicação: a tela diz isso onde se procura editar. */
  it('diz que a aplicação não se edita, na lista onde alguém procuraria o botão', () => {
    const element = load([application()]);

    expect(text(element)).toContain('não se edita');
    expect(text(element)).toContain('exclua e cadastre de novo');
    expect(
      [...element.querySelectorAll('button')].some((b) => b.textContent?.includes('Editar')),
    ).toBe(false);
  });
});
