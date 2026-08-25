import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { Operation, UpdateOperationResult } from '../../../core/models/portfolio.models';
import { OperationsComponent } from './operations.component';

function buy(overrides: Partial<Operation> = {}): Operation {
  return {
    id: 'op-1',
    assetId: 'asset-1',
    custodianId: 'cust-1',
    type: 'BUY',
    operationDate: '2026-03-10',
    quantity: '100.00000000',
    unitPrice: '34.90000000',
    fees: '9.90',
    splitRatioFrom: null,
    splitRatioTo: null,
    bonusQuantity: null,
    bonusCostValue: null,
    totalAmount: null,
    notes: null,
    importBatchId: null,
    cashMovement: {
      transactionId: 'tx-1',
      accountId: 'acc-1',
      direction: 'DEBIT',
      amount: '3499.90',
      paidAt: '2026-03-10T12:00:00.000Z',
    },
    ...overrides,
  };
}

describe('OperationsComponent', () => {
  let fixture: ComponentFixture<OperationsComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(OperationsComponent);
    http = TestBed.inject(HttpTestingController);
  });

  function render(operations: Operation[]): HTMLElement {
    fixture.detectChanges();
    http
      .match((request) => request.url === `${environment.apiUrl}/operations`)
      .forEach((request) => request.flush(operations));
    http
      .match((request) => request.url === `${environment.apiUrl}/assets`)
      .forEach((request) =>
        request.flush([{ id: 'asset-1', ticker: 'PETR4', name: 'Petrobras', class: 'ACAO' }]),
      );
    http
      .match((request) => request.url === `${environment.apiUrl}/custodians`)
      .forEach((request) => request.flush([{ id: 'cust-1', name: 'XP' }]));
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function text(element: HTMLElement): string {
    return (element.textContent ?? '').replace(/\s+/g, ' ');
  }

  function actions(element: HTMLElement): string[] {
    return [...element.querySelectorAll('td.actions button')].map((button) =>
      (button.textContent ?? '').trim(),
    );
  }

  /** Entrega o resultado do PATCH à lista, como o diálogo faria. */
  function reportSaved(result: Partial<UpdateOperationResult>): HTMLElement {
    const component = fixture.componentInstance as unknown as {
      onSaved(value: UpdateOperationResult): void;
    };
    component.onSaved({
      operation: buy(),
      cashMovementChange: 'UNCHANGED',
      detachedFromImportBatch: false,
      ...result,
    });
    fixture.detectChanges();
    http
      .match((request) => request.url === `${environment.apiUrl}/operations`)
      .forEach((request) => request.flush([buy()]));
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('oferece corrigir ao lado de excluir', () => {
    const element = render([buy()]);
    expect(actions(element)).toEqual(['Corrigir', 'Excluir']);
  });

  it('abre o diálogo de correção na linha escolhida', () => {
    const element = render([buy()]);
    const corrigir = [...element.querySelectorAll('td.actions button')].find(
      (button) => (button.textContent ?? '').trim() === 'Corrigir',
    ) as HTMLButtonElement;

    corrigir.click();
    fixture.detectChanges();
    http
      .match((request) => request.url === `${environment.apiUrl}/accounts`)
      .forEach((request) => request.flush([{ id: 'acc-1', name: 'Nubank', archivedAt: null }]));
    fixture.detectChanges();

    expect(element.querySelector('#edit-quantity')).not.toBeNull();
    expect(text(element)).toContain('Tipo, ativo e corretora não se editam');
  });

  /** Os dois avisos da resposta não regravam nada — e por isso precisam de tela. */
  it('mostra o aviso de série obsoleta com a ação de reconstruir', () => {
    render([buy()]);
    const element = reportSaved({
      snapshotStaleWarning:
        'A série de patrimônio tem 3 mês(es) com snapshot em 2026-03 ou depois.',
    });

    expect(text(element)).toContain('A série de patrimônio tem 3 mês(es)');
    expect(text(element)).toContain('Reconstruir série');
  });

  it('mostra o aviso de apuração com o caminho para o Fiscal do ano', () => {
    render([buy()]);
    const element = reportSaved({
      taxAssessmentWarning: 'A apuração de ações/BDR mudou a partir de 2026-03.',
    });

    expect(text(element)).toContain('A apuração de ações/BDR mudou a partir de 2026-03.');
    expect(text(element)).toContain('Conferir a apuração de 2026');
  });

  it('diz o que aconteceu com o caixa em cada desfecho', () => {
    render([buy()]);
    expect(text(reportSaved({ cashMovementChange: 'CREATED' }))).toContain(
      'movimento de caixa foi CRIADO',
    );
    expect(text(reportSaved({ cashMovementChange: 'REMOVED' }))).toContain(
      'movimento de caixa foi REMOVIDO',
    );
    expect(text(reportSaved({ cashMovementChange: 'UPDATED' }))).toContain(
      'movimento de caixa foi ATUALIZADO',
    );
    expect(text(reportSaved({ cashMovementChange: 'UNCHANGED' }))).toContain(
      'movimento de caixa continua como estava',
    );
  });

  it('não inventa frase de caixa quando a operação nunca tocou no caixa', () => {
    render([buy()]);
    const element = reportSaved({ cashMovementChange: 'NONE' });
    expect(text(element)).toContain('Operação corrigida.');
    expect(text(element)).not.toContain('movimento de caixa');
  });

  /**
   * A linha desvinculada some do lote: quem desfizer aquela importação não vai
   * mais encontrá-la lá, e precisa saber qual foi.
   */
  it('marca a linha que saiu do lote de importação', () => {
    const element0 = render([buy({ importBatchId: 'lote-1' })]);
    expect(text(element0)).not.toContain('fora do lote');

    const element = reportSaved({ detachedFromImportBatch: true });
    expect(text(element)).toContain('saiu do lote de importação');
    expect(text(element)).toContain('fora do lote');
  });
});
