import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { Goal } from '../../core/models/goal.models';
import { GoalsComponent } from './goals.component';

function goal(overrides: Partial<Goal> = {}, progress: Partial<Goal['progress']> = {}): Goal {
  return {
    id: 'goal-1',
    name: 'Aposentadoria',
    targetAmount: '60000.00',
    targetDate: '2027-12-31',
    source: {
      type: 'PATRIMONIO_TOTAL',
      assetClass: null,
      custodianId: null,
      custodianName: null,
      walletId: null,
      walletName: null,
    },
    status: 'EM_ANDAMENTO',
    achievedAt: null,
    progress: {
      currentAmount: '3805.00',
      remainingAmount: '56195.00',
      percentage: '6.34',
      monthsRemaining: 16,
      requiredMonthlyContribution: '3512.19',
      overdue: false,
      ...progress,
    },
    ...overrides,
  };
}

describe('GoalsComponent', () => {
  let fixture: ComponentFixture<GoalsComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      // `provideRouter` entrou junto com o link da fonte para carteira e
      // corretora: o componente passou a usar routerLink.
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(GoalsComponent);
    http = TestBed.inject(HttpTestingController);
  });

  function render(goals: Goal[]): HTMLElement {
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/goals`).flush(goals);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  /** O `Intl` separa "R$" do número com espaço não-quebrável. */
  function text(element: HTMLElement): string {
    return (element.textContent ?? '').replace(/\u00a0/g, ' ');
  }

  function actions(element: HTMLElement): string[] {
    return [...element.querySelectorAll('.actions button')].map((b) =>
      (b.textContent ?? '').trim(),
    );
  }

  it('mostra o aporte mensal com a ressalva de que ignora rendimento', () => {
    const element = render([goal()]);
    const content = text(element);

    expect(content).toContain('R$ 3.512,19');
    expect(content).toContain('por mês até 31/12/2027');
    expect(content).toContain('não considera rendimento');
  });

  it('em meta atingida, diz que o valor é o do momento do atingimento', () => {
    const element = render([
      goal(
        { status: 'ATINGIDA', achievedAt: '2026-08-18T23:32:18.324Z' },
        {
          percentage: '100.00',
          remainingAmount: '0.00',
          requiredMonthlyContribution: null,
          monthsRemaining: null,
        },
      ),
    ]);
    const content = text(element);

    expect(content).toContain('Atingida em 18/08/2026');
    expect(content).toContain('Valor no momento em que foi atingida');
    expect(content).toContain('continua atingida mesmo que o patrimônio caia');
    // Nada de "faltam" nem de aporte: a meta não regride e não tem mais prazo.
    expect(content).not.toContain('Faltam');
    expect(content).not.toContain('por mês até');
  });

  it('não apresenta o faltante como aporte mensal quando o prazo venceu', () => {
    // A API devolve requiredMonthlyContribution igual ao faltante inteiro
    // quando monthsRemaining é 0 — verificado na produção.
    const element = render([
      goal(
        { targetDate: '2026-01-31' },
        {
          overdue: true,
          monthsRemaining: 0,
          requiredMonthlyContribution: '96194.00',
          remainingAmount: '96194.00',
        },
      ),
    ]);
    const content = text(element);

    expect(content).toContain('Prazo vencido');
    expect(content).toContain('O prazo era 31/01/2026');
    expect(content).not.toContain('por mês até');
  });

  it('explica que arquivar não apaga a meta', () => {
    const element = render([goal({ id: 'g2', status: 'CANCELADA' })]);
    const content = text(element);

    expect(content).toContain('Arquivadas');
    expect(content).toContain('Cancelar não apaga nada');
    expect(content).toContain('reabrir devolve a meta ao acompanhamento');
  });

  it('oferece arquivar só em meta em andamento', () => {
    expect(actions(render([goal()]))).toEqual(['Editar', 'Arquivar', 'Excluir']);
  });

  it('oferece reabrir em meta arquivada', () => {
    expect(actions(render([goal({ status: 'CANCELADA' })]))).toEqual([
      'Editar',
      'Reabrir',
      'Excluir',
    ]);
  });

  it('não oferece arquivar em meta atingida, que a API recusaria', () => {
    const element = render([goal({ status: 'ATINGIDA', achievedAt: '2026-08-18T00:00:00.000Z' })]);

    expect(actions(element)).toEqual(['Editar', 'Excluir']);
  });

  it('descreve a fonte de cada meta pelo nome que a API resolveu', () => {
    const element = render([
      goal({
        source: {
          type: 'CARTEIRA',
          assetClass: null,
          custodianId: null,
          custodianName: null,
          walletId: 'w1',
          walletName: 'Reserva de emergência',
        },
      }),
    ]);

    expect(text(element)).toContain('Carteira Reserva de emergência');
  });
});
