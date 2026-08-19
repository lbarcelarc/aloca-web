import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { AllocationTarget, RebalanceSimulation } from '../../../core/models/rebalance.models';
import { SimulateComponent } from './simulate.component';

const CLASS_TARGET: AllocationTarget = {
  id: 't-acao',
  assetId: null,
  assetClass: 'ACAO',
  targetPercentage: '30.00',
};

const ASSET_TARGET: AllocationTarget = {
  id: 't-petr',
  assetId: 'petr',
  assetClass: null,
  targetPercentage: '15.00',
};

/** Resposta real da produção, com recomendação de classe, renda fixa e alerta. */
const SIMULATION: RebalanceSimulation = {
  currentTotalPatrimony: '19800.00',
  contributionAmount: '5000.00',
  newTotalPatrimony: '24800.00',
  totalAllocatedTargetPercentage: '85.00',
  unallocatedAmount: '750.00',
  recommendations: [
    {
      assetClass: 'ACAO',
      assetId: 'vale',
      assetTicker: 'VALE3',
      targetPercentage: '30.00',
      currentValue: '6000.00',
      targetValue: '7440.00',
      gap: '1440.00',
      suggestedAmount: '956.25',
      note: null,
    },
    {
      assetClass: 'RENDA_FIXA',
      assetId: null,
      assetTicker: null,
      targetPercentage: '20.00',
      currentValue: '0.00',
      targetValue: '4960.00',
      gap: '4960.00',
      suggestedAmount: '3293.75',
      note: 'Aportar em nova aplicação de renda fixa (CDB/LCI/LCA) — não há um ativo reutilizável para apontar.',
    },
  ],
  alerts: [
    {
      assetClass: 'CRIPTO',
      assetId: null,
      assetTicker: null,
      targetPercentage: '20.00',
      currentValue: '10000.00',
      targetValue: '4960.00',
      excessPercentage: '101.61',
    },
  ],
};

describe('SimulateComponent', () => {
  let fixture: ComponentFixture<SimulateComponent>;
  let http: HttpTestingController;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(SimulateComponent);
    http = TestBed.inject(HttpTestingController);
    element = fixture.nativeElement as HTMLElement;
  });

  function start(targets: AllocationTarget[]): void {
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/rebalance/targets`).flush(targets);
    http.match(`${environment.apiUrl}/assets`).forEach((r) =>
      r.flush([
        { id: 'petr', ticker: 'PETR4', name: 'Petrobras PN', class: 'ACAO', currency: 'BRL' },
        { id: 'vale', ticker: 'VALE3', name: 'Vale ON', class: 'ACAO', currency: 'BRL' },
      ]),
    );
    fixture.detectChanges();
  }

  function run(simulation: RebalanceSimulation): void {
    const input = element.querySelector<HTMLInputElement>('#contribution')!;
    input.value = '5000';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    element.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    http.expectOne(`${environment.apiUrl}/rebalance/simulate`).flush(simulation);
    fixture.detectChanges();
  }

  function text(): string {
    return (element.textContent ?? '').replace(/ /g, ' ');
  }

  it('pede metas antes de oferecer o formulário', () => {
    start([]);

    expect(text()).toContain('Defina as metas primeiro');
    expect(element.querySelector('#contribution')).toBeNull();
  });

  it('mostra as compras recomendadas com os valores da API', () => {
    start([CLASS_TARGET, ASSET_TARGET]);
    run(SIMULATION);
    const content = text();

    expect(content).toContain('Comprar R$ 956,25 em');
    expect(content).toContain('VALE3');
    expect(content).toContain('faltam R$ 1.440,00');
  });

  it('apresenta o alerta como informação, nunca como ação', () => {
    start([CLASS_TARGET, ASSET_TARGET]);
    run(SIMULATION);
    const content = text();

    expect(content).toContain('Só para você saber');
    expect(content).toContain('101,61% acima do alvo');
    expect(content).toContain('Não há ação sugerida aqui');
    expect(content).toContain('nunca recomenda venda');

    // O alerta não pode ter botão nenhum — nem "vender", nem "rebalancear".
    const alerts = element.querySelector('.alerts')!;
    expect(alerts.querySelectorAll('button').length).toBe(0);
    expect(content).not.toContain('Vender');
  });

  it('usa o texto da API para renda fixa, que não tem cota a comprar', () => {
    start([CLASS_TARGET, ASSET_TARGET]);
    run(SIMULATION);
    const content = text();

    expect(content).toContain('Aplicar R$ 3.293,75 em');
    expect(content).toContain('nova aplicação de renda fixa');
  });

  it('explica a precedência na recomendação vinda da meta de classe', () => {
    start([CLASS_TARGET, ASSET_TARGET]);
    run(SIMULATION);

    // VALE3 não tem meta própria: a recomendação veio da meta da classe.
    expect(text()).toContain('vale para os ativos');
    expect(text()).toContain('sem meta própria');
  });

  it('rotula como meta própria quando o ativo tem meta dele', () => {
    start([CLASS_TARGET, ASSET_TARGET]);
    run({
      ...SIMULATION,
      recommendations: [
        {
          ...SIMULATION.recommendations[0],
          assetId: 'petr',
          assetTicker: 'PETR4',
          targetPercentage: '15.00',
        },
      ],
      alerts: [],
    });

    expect(text()).toContain('Meta própria deste ativo');
    expect(text()).not.toContain('sem meta própria');
  });

  it('explica o dinheiro que ficou fora das recomendações', () => {
    start([CLASS_TARGET, ASSET_TARGET]);
    run(SIMULATION);
    const content = text();

    expect(content).toContain('R$ 750,00');
    expect(content).toContain('ficaram fora das recomendações');
    expect(content).toContain('Esse dinheiro não sumiu');
    expect(content).toContain('85%');
  });
});
