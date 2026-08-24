import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { TransactionFormComponent } from './transaction-form.component';

const CONTA = { id: 'acc-1', name: 'Corrente', type: 'CHECKING', archivedAt: null };
const CARTAO = {
  id: 'card-1',
  name: 'Nubank',
  type: 'CREDIT_CARD',
  closingDay: 25,
  dueDay: 5,
  archivedAt: null,
};

describe('TransactionFormComponent', () => {
  let fixture: ComponentFixture<TransactionFormComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(TransactionFormComponent);
    fixture.componentRef.setInput('mode', 'create');
    fixture.componentRef.setInput('month', '2026-08');
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http
      .match((r) => r.url === `${environment.apiUrl}/categories`)
      .forEach((r) => r.flush([{ id: 'cat-1', name: 'Casa', type: 'EXPENSE', archivedAt: null }]));
    http
      .match((r) => r.url === `${environment.apiUrl}/accounts`)
      .forEach((r) => r.flush([CONTA, CARTAO]));
    fixture.detectChanges();
  });

  function text(): string {
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
  }

  function preencher(accountId: string): void {
    const component = fixture.componentInstance as unknown as {
      form: { patchValue(value: Record<string, string>): void };
      purchaseDate: { setValue(value: string): void };
      submit(): void;
    };
    component.form.patchValue({
      description: 'Geladeira',
      categoryId: 'cat-1',
      accountId,
      amount: '1200,00',
      dueDate: '2026-08-30',
      competenceMonth: '2026-08',
    });
    component.purchaseDate.setValue('2026-08-26');
    fixture.detectChanges();
  }

  it('manda compra de cartão para /card-purchase, com purchaseDate e sem competência', () => {
    preencher('card-1');
    (fixture.componentInstance as unknown as { submit(): void }).submit();

    const request = http.expectOne(`${environment.apiUrl}/transactions/card-purchase`);
    const body = request.request.body as Record<string, unknown>;

    expect(body['purchaseDate']).toBe('2026-08-26');
    // A API RECUSA os dois: eles são derivados da regra de fechamento.
    expect(body['competenceDate']).toBeUndefined();
    expect(body['dueDate']).toBeUndefined();
    request.flush([]);
  });

  it('manda lançamento de conta de caixa para /transactions, como antes', () => {
    preencher('acc-1');
    (fixture.componentInstance as unknown as { submit(): void }).submit();

    const request = http.expectOne(`${environment.apiUrl}/transactions`);
    expect((request.request.body as Record<string, unknown>)['competenceDate']).toBe('2026-08-01');
    request.flush([]);
  });

  it('no cartão, pede a data da compra e explica que a fatura é derivada', () => {
    preencher('card-1');

    expect(text()).toContain('Data da compra');
    expect(text()).toContain('é o cartão que decide, pelo dia de fechamento');
  });
});
