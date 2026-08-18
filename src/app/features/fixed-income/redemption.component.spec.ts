import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import {
  FixedIncomeApplication,
  RedemptionSimulation,
} from '../../core/models/fixed-income.models';
import { RedemptionComponent } from './redemption.component';

function application(overrides: Partial<FixedIncomeApplication> = {}): FixedIncomeApplication {
  return {
    id: 'app-1',
    custodianId: 'cus-1',
    walletId: 'wal-1',
    paperType: 'CDB',
    indexType: 'CDI',
    contractedRate: '13.2000',
    principal: '20000.00',
    applicationDate: '2026-08-05',
    status: 'ATIVA',
    redemptionDate: null,
    grossRedemptionValue: null,
    iofWithheld: null,
    irWithheld: null,
    netRedemptionValue: null,
    ...overrides,
  };
}

/** Resposta real da produção: CDB de 13 dias, com IOF de 56% do rendimento. */
const WITH_IOF: RedemptionSimulation = {
  daysElapsed: 13,
  grossYield: '88.51',
  grossValue: '20088.51',
  iofRate: '56.00',
  iofWithheld: '49.57',
  irRate: '22.50',
  irWithheld: '8.76',
  netValue: '20030.18',
};

/** Resposta real da produção: LCI de 8 dias, isenta dos dois impostos. */
const EXEMPT: RedemptionSimulation = {
  daysElapsed: 8,
  grossYield: '11.65',
  grossValue: '5011.65',
  iofRate: '0.00',
  iofWithheld: '0.00',
  irRate: '0.00',
  irWithheld: '0.00',
  netValue: '5011.65',
};

describe('RedemptionComponent', () => {
  let fixture: ComponentFixture<RedemptionComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(RedemptionComponent);
    http = TestBed.inject(HttpTestingController);
  });

  /** O `Intl` separa "R$" do número com espaço não-quebrável. */
  function text(): string {
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\u00a0/g, ' ');
  }

  function open(app: FixedIncomeApplication, simulation: RedemptionSimulation): HTMLElement {
    fixture.componentRef.setInput('application', app);
    fixture.componentRef.setInput('custodianName', 'Banco Teste');
    fixture.detectChanges();
    http
      .expectOne((request) =>
        request.url.endsWith(`/fixed-income/applications/${app.id}/simulate-redemption`),
      )
      .flush(simulation);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('mostra a cascata do bruto ao líquido, com as deduções separadas', () => {
    open(application(), WITH_IOF);
    const content = text();

    expect(content).toContain('R$ 20.000,00'); // principal, do cadastro
    expect(content).toContain('R$ 88,51'); // rendimento, da API
    expect(content).toContain('R$ 20.088,51'); // bruto
    expect(content).toContain('R$ 49,57'); // IOF
    expect(content).toContain('R$ 8,76'); // IR
    expect(content).toContain('R$ 20.030,18'); // líquido
    expect(content).toContain('13 dias de aplicação');
  });

  it('explica por que o IOF está incidindo, em vez de só exibir o valor', () => {
    open(application(), WITH_IOF);
    const content = text();

    expect(content).toContain('56% do rendimento');
    expect(content).toContain('13 dias após a aplicação');
    expect(content).toContain('zera a partir do 30º dia');
  });

  it('avisa que a base do IR já está líquida de IOF', () => {
    open(application(), WITH_IOF);
    const content = text();

    expect(content).toContain('22,5%');
    expect(content).toContain('resgate em até 180 dias');
    expect(content).toContain('já descontado do IOF');
  });

  it('em LCI explica a isenção e não mostra linhas de imposto zeradas', () => {
    const element = open(
      application({ id: 'app-2', paperType: 'LCI', principal: '5000.00' }),
      EXEMPT,
    );

    expect(text()).toContain('LCI é isenta de IR e de IOF');
    expect(element.querySelectorAll('.deduction').length).toBe(0);
    expect(text()).not.toContain('IOF retido');
    expect(text()).not.toContain('IR retido');
  });

  it('exige confirmação explícita e avisa que o resgate é irreversível', () => {
    const element = open(application(), WITH_IOF);

    const advance = [...element.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Registrar resgate nesta data'),
    );
    advance?.click();
    fixture.detectChanges();

    expect(text()).toContain('O resgate é irreversível');
    // Os números confirmados são os mesmos que foram simulados.
    expect(text()).toContain('R$ 20.030,18');
    http.expectNone((request) => request.url.endsWith('/redeem'));
  });

  it('resgata na mesma data que foi simulada', () => {
    const element = open(application(), WITH_IOF);
    const date = element.querySelector<HTMLInputElement>('#redemption-date')!.value;

    [...element.querySelectorAll('button')]
      .find((button) => button.textContent?.includes('Registrar resgate nesta data'))
      ?.click();
    fixture.detectChanges();
    [...element.querySelectorAll('button')]
      .find((button) => button.textContent?.includes('Confirmar resgate'))
      ?.click();

    const request = http.expectOne(`${environment.apiUrl}/fixed-income/applications/app-1/redeem`);
    expect(request.request.body).toEqual({ redemptionDate: date });
  });

  it('não deixa escolher data anterior ou igual à aplicação', () => {
    const element = open(application(), WITH_IOF);
    const input = element.querySelector<HTMLInputElement>('#redemption-date')!;

    // A API recusa resgate na data da aplicação; o seletor começa no dia seguinte.
    expect(input.min).toBe('2026-08-06');
  });
});
