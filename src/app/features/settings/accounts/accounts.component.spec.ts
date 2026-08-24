import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { AccountsComponent } from './accounts.component';

/**
 * O CICLO DO CARTÃO, lido na tela.
 *
 * Esta tela não tinha teste, e o defeito que passou era invisível ao
 * compilador: `formIsCard` era um `computed` sobre `form.controls.type.value`.
 * `FormControl` não é signal, então ele calculava uma vez — com "Conta
 * corrente" — e nunca mais. Escolher "Cartão de crédito" não revelava os
 * campos de fechamento e vencimento, e os dois dias também não iam no payload;
 * a API recusava com 400 exigindo campos que a tela não oferecia.
 *
 * Era impossível criar um cartão pelo app — e, sem cartão, faturas, compra
 * parcelada e estorno ficavam inalcançáveis. Nada disso aparece em teste que
 * chama método: o payload é montado certo QUANDO o sinal está certo.
 */
describe('AccountsComponent', () => {
  let fixture: ComponentFixture<AccountsComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(AccountsComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.match((r) => r.url === `${environment.apiUrl}/accounts`).forEach((r) => r.flush([]));
    fixture.detectChanges();
  });

  function query(selector: string): HTMLElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }

  function abrirFormulario(): void {
    const novo = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(
      (b) => (b.textContent ?? '').trim() === 'Nova conta',
    ) as HTMLButtonElement;
    novo.click();
    fixture.detectChanges();
  }

  function escolherTipo(value: string): void {
    const select = query('#account-type') as HTMLSelectElement;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function preencher(nome: string, saldo: string): void {
    for (const [id, valor] of [
      ['#account-name', nome],
      ['#account-balance', saldo],
    ] as const) {
      const campo = query(id) as HTMLInputElement;
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
    }
    fixture.detectChanges();
  }

  it('conta de caixa NÃO mostra o ciclo da fatura', () => {
    abrirFormulario();

    expect(query('#account-closing')).toBeNull();
    expect(query('#account-due')).toBeNull();
  });

  it('escolher cartão REVELA fechamento e vencimento', () => {
    abrirFormulario();
    escolherTipo('CREDIT_CARD');

    // Sem estes dois campos não há como criar um cartão: a API os exige.
    expect(query('#account-closing')).not.toBeNull();
    expect(query('#account-due')).not.toBeNull();
  });

  it('voltar para conta de caixa esconde o ciclo de novo', () => {
    abrirFormulario();
    escolherTipo('CREDIT_CARD');
    expect(query('#account-closing')).not.toBeNull();

    escolherTipo('CHECKING');

    expect(query('#account-closing')).toBeNull();
  });

  it('manda closingDay e dueDay ao criar um cartão', () => {
    abrirFormulario();
    escolherTipo('CREDIT_CARD');
    preencher('Cartão Itaú', '0,00');

    const fechamento = query('#account-closing') as HTMLInputElement;
    fechamento.value = '25';
    fechamento.dispatchEvent(new Event('input'));
    const vencimento = query('#account-due') as HTMLInputElement;
    vencimento.value = '5';
    vencimento.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    (
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(
        (b) => (b.textContent ?? '').trim() === 'Salvar',
      ) as HTMLButtonElement
    ).click();

    const request = http.expectOne(`${environment.apiUrl}/accounts`);
    const body = request.request.body as Record<string, unknown>;
    expect(body['type']).toBe('CREDIT_CARD');
    expect(body['closingDay']).toBe(25);
    expect(body['dueDay']).toBe(5);
    request.flush({ id: 'acc-1' });
  });

  it('conta de caixa NÃO leva os dois dias — a API recusa nos dois sentidos', () => {
    abrirFormulario();
    preencher('Corrente', '100,00');

    (
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(
        (b) => (b.textContent ?? '').trim() === 'Salvar',
      ) as HTMLButtonElement
    ).click();

    const request = http.expectOne(`${environment.apiUrl}/accounts`);
    const body = request.request.body as Record<string, unknown>;
    expect(body['closingDay']).toBeUndefined();
    expect(body['dueDay']).toBeUndefined();
    request.flush({ id: 'acc-2' });
  });
});
