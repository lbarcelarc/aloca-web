import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import {
  FixedIncomeApplication,
  RedemptionSimulation,
  SeriesCoverage,
} from '../../core/models/fixed-income.models';
import { RedemptionComponent } from './redemption.component';
import { figurasSemIdioma, figurasSobrescritas } from '../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../shared/testing/card-guard';

function application(overrides: Partial<FixedIncomeApplication> = {}): FixedIncomeApplication {
  return {
    id: 1,
    custodianId: 2,
    paperType: 'CDB',
    indexType: 'CDI',
    rateMode: 'RESOLVED',
    contractedRate: '13.2000',
    indexPercentage: null,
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
  businessDays: null,
  coverage: null,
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
  businessDays: null,
  coverage: null,
  grossYield: '11.65',
  grossValue: '5011.65',
  iofRate: '0.00',
  iofWithheld: '0.00',
  irRate: '0.00',
  irWithheld: '0.00',
  netValue: '5011.65',
};

/** Aplicação indexada: 115% do CDI, sem taxa efetiva nenhuma. */
function indexedApplication(): FixedIncomeApplication {
  return application({
    id: 3,
    rateMode: 'INDEXED',
    contractedRate: null,
    indexPercentage: '115.0000',
  });
}

function coverage(overrides: Partial<SeriesCoverage> = {}): SeriesCoverage {
  return {
    indexType: 'CDI',
    from: '2026-08-05',
    through: '2026-08-25',
    coveredThrough: '2026-08-25',
    complete: true,
    businessDays: 14,
    source: 'BCB_SGS_12',
    note: 'Rendimento apurado sobre 14 dia(s) útil(eis) de CDI, com a série completa até 2026-08-25.',
    ...overrides,
  };
}

/** Indexada com a série completa: as duas contagens de dias aparecem. */
const INDEXED_COMPLETE: RedemptionSimulation = {
  ...WITH_IOF,
  businessDays: 14,
  coverage: coverage(),
};

/** Indexada com a ponta da série faltando: o valor é real, e é parcial. */
const INDEXED_PARTIAL: RedemptionSimulation = {
  ...WITH_IOF,
  businessDays: 12,
  coverage: coverage({
    coveredThrough: '2026-08-21',
    complete: false,
    businessDays: 12,
    note: 'Rendimento apurado sobre 12 dia(s) útil(eis) de CDI, com a série publicada até 2026-08-21 — faltam dias até 2026-08-25.',
  }),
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
    // A GUARDA DO POSTO, em toda renderização deste arquivo: dinheiro fora
    // de slot de figura, e corpo do posto decidido por regra de componente.
    expect(figurasSemIdioma(fixture.nativeElement as HTMLElement)).toEqual([]);
    expect(figurasSobrescritas(fixture.nativeElement as HTMLElement)).toEqual([]);
    expect(superficiesForaDoCartao(fixture.nativeElement as HTMLElement)).toEqual([]);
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
    const element = open(application({ id: 4, paperType: 'LCI', principal: '5000.00' }), EXEMPT);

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

    const request = http.expectOne(`${environment.apiUrl}/fixed-income/applications/1/redeem`);
    expect(request.request.body).toEqual({ redemptionDate: date });
  });

  /** Vai até a confirmação e faz o `redeem` falhar com o status dado. */
  function redeemFailing(status: number, message: string): HTMLElement {
    const element = open(indexedApplication(), INDEXED_COMPLETE);

    [...element.querySelectorAll('button')]
      .find((button) => button.textContent?.includes('Registrar resgate nesta data'))
      ?.click();
    fixture.detectChanges();
    [...element.querySelectorAll('button')]
      .find((button) => button.textContent?.includes('Confirmar resgate'))
      ?.click();

    http
      .expectOne(`${environment.apiUrl}/fixed-income/applications/3/redeem`)
      .flush({ statusCode: status, message }, { status, statusText: 'Error' });
    fixture.detectChanges();
    return element;
  }

  it('mostra a taxa contratada de um indexado como percentual do CDI, nunca ao ano', () => {
    open(indexedApplication(), INDEXED_COMPLETE);

    expect(text()).toContain('115% do CDI');
    // "115% a.a." é o erro que a feature existe para impedir: seriam mil vezes
    // mais do que o papel rende.
    expect(text()).not.toContain('115% a.a.');
  });

  it('exibe as duas contagens de dias, cada uma com o que ela decide', () => {
    open(indexedApplication(), INDEXED_COMPLETE);
    const content = text();

    // Dias corridos definem a alíquota; dias úteis são o expoente do CDI.
    expect(content).toContain('13 dias de aplicação');
    expect(content).toContain('14 dias úteis de CDI');
  });

  it('em RESOLVED não inventa dias úteis nem cobertura', () => {
    open(application(), WITH_IOF);

    expect(text()).not.toContain('dias úteis de CDI');
    expect(text()).not.toContain('série');
  });

  it('exibe a nota da cobertura junto do valor quando ela está incompleta', () => {
    open(indexedApplication(), INDEXED_PARTIAL);
    const content = text();

    expect(content).toContain('Valor parcial');
    // A frase da API vai inteira: é ela que nomeia até onde a série alcançou.
    expect(content).toContain('publicada até 2026-08-21');
    expect(content).toContain('faltam dias até 2026-08-25');
  });

  it('não oferece registrar resgate enquanto a cobertura está incompleta', () => {
    const element = open(indexedApplication(), INDEXED_PARTIAL);

    const advance = [...element.querySelectorAll('button')].filter((button) =>
      button.textContent?.includes('Registrar resgate nesta data'),
    );
    expect(advance.length).toBe(0);
    expect(text()).toContain('O resgate ainda não pode ser registrado nesta data');
    expect(element.querySelectorAll('.ui-alert.is-coverage').length).toBeGreaterThan(0);
    expect(element.querySelectorAll('.ui-alert.warning').length).toBe(0);
    // O caminho oferecido é seguir simulando, não um beco.
    expect(
      [...element.querySelectorAll('button')].some((button) =>
        button.textContent?.includes('Simular de novo'),
      ),
    ).toBe(true);
  });

  it('com a série completa o resgate volta a ser oferecido', () => {
    const element = open(indexedApplication(), INDEXED_COMPLETE);

    expect(
      [...element.querySelectorAll('button')].some((button) =>
        button.textContent?.includes('Registrar resgate nesta data'),
      ),
    ).toBe(true);
    expect(text()).not.toContain('ainda não pode ser registrado');
  });

  /**
   * O 409 chega quando a ponta da série vira entre simular e confirmar. Ele
   * não é erro de quem clicou, e a tela precisa dizer isso — inclusive que
   * nada foi alterado.
   */
  it('lê o 409 do resgate como "aguarde ou simule de novo", não como erro genérico', () => {
    const element = redeemFailing(
      409,
      'A série do CDI está publicada até 2026-08-21, e o resgate precisa dela até 2026-08-25. Aguarde a publicação.',
    );
    const content = text();

    expect(content).toContain('falta CDI publicado até essa data');
    expect(content).toContain('publicada até 2026-08-21'); // a frase da API, inteira
    expect(content).toContain('Nada foi alterado');
    expect(
      [...element.querySelectorAll('button')].some((button) =>
        button.textContent?.includes('Simular de novo'),
      ),
    ).toBe(true);
    // Recusa temporária não se veste do vermelho de falha: nem o alerta
    // vermelho genérico, nem o `.warning` local (que é o do resgate
    // irreversível, e é destrutivo de propósito).
    expect(element.querySelectorAll('.ui-alert.is-negative').length).toBe(0);
    expect(element.querySelectorAll('.ui-alert.warning').length).toBe(0);
    expect(element.querySelectorAll('.ui-alert.is-coverage').length).toBeGreaterThan(0);
  });

  it('distingue o 503 da série indisponível de uma falha qualquer', () => {
    redeemFailing(
      503,
      'A série do CDI não está disponível: o Banco Central não respondeu e não há histórico gravado para o período.',
    );
    const content = text();

    expect(content).toContain('A série do CDI não respondeu agora');
    expect(content).toContain('não é zero, é desconhecido');
    expect(content).not.toContain('falta CDI publicado até essa data');
  });

  it('não deixa escolher data anterior ou igual à aplicação', () => {
    const element = open(application(), WITH_IOF);
    const input = element.querySelector<HTMLInputElement>('#redemption-date')!;

    // A API recusa resgate na data da aplicação; o seletor começa no dia seguinte.
    expect(input.min).toBe('2026-08-06');
  });
});
