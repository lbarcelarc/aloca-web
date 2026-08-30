import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { TransactionFormComponent } from './transaction-form.component';

const CONTA = { id: 1, name: 'Corrente', type: 'CHECKING', archivedAt: null };
const CATEGORIAS = [
  { id: 2, name: 'Casa', type: 'EXPENSE', archivedAt: null },
  { id: 3, name: 'Reembolso', type: 'INCOME', archivedAt: null },
];
const CARTAO = {
  id: 4,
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
      .forEach((r) => r.flush(CATEGORIAS));
    http
      .match((r) => r.url === `${environment.apiUrl}/accounts`)
      .forEach((r) => r.flush([CONTA, CARTAO]));
    fixture.detectChanges();
  });

  function text(): string {
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
  }

  function query(selector: string): HTMLElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }

  /** Troca o tipo pelo SELECT da tela, para passar por `syncCategory`. */
  function escolherTipo(value: 'EXPENSE' | 'INCOME'): void {
    const select = query('#tx-type') as HTMLSelectElement;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function form(): {
    valid: boolean;
    patchValue(value: Record<string, string>): void;
    controls: Record<string, { disabled: boolean }>;
  } {
    return (
      fixture.componentInstance as unknown as {
        form: {
          valid: boolean;
          patchValue(value: Record<string, string>): void;
          controls: Record<string, { disabled: boolean }>;
        };
      }
    ).form;
  }

  function preencher(accountId: string): void {
    const component = fixture.componentInstance as unknown as {
      form: { patchValue(value: Record<string, string>): void };
      purchaseDate: { setValue(value: string): void };
      submit(): void;
    };
    component.form.patchValue({
      description: 'Geladeira',
      categoryId: '2',
      accountId,
      amount: '1200,00',
      dueDate: '2026-08-30',
      competenceMonth: '2026-08',
    });
    component.purchaseDate.setValue('2026-08-26');
    fixture.detectChanges();
  }

  it('manda compra de cartão para /card-purchase, com purchaseDate e sem competência', () => {
    preencher('4');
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
    preencher('1');
    (fixture.componentInstance as unknown as { submit(): void }).submit();

    const request = http.expectOne(`${environment.apiUrl}/transactions`);
    const body = request.request.body as Record<string, unknown>;
    expect(body['competenceDate']).toBe('2026-08-01');
    // Os ids saem INTEIROS. Os controles guardam texto — é o que o `<select>`
    // devolve —, e a conversão acontece ao montar o corpo. Sem ela o corpo
    // levaria `"1"`, que a API de hoje até aceita por coerção do
    // `@Type(() => Number)`: o erro não apareceria aqui, apareceria em toda
    // comparação de id na tela. Por isso a asserção é de TIPO, não só de valor.
    expect(body['accountId']).toBe(1);
    expect(typeof body['accountId']).toBe('number');
    expect(typeof body['categoryId']).toBe('number');
    request.flush([]);
  });

  it('no cartão, pede a data da compra e explica que a fatura é derivada', () => {
    preencher('4');

    expect(text()).toContain('Data da compra');
    expect(text()).toContain('é o cartão que decide, pelo dia de fechamento');
  });

  /**
   * TESTE PELO NEGATIVO — a razão de a exclusão ser estrutural.
   *
   * Antes, competência e vencimento saíam da tela com `[hidden]` e continuavam
   * no formulário com `Validators.required` ativo; só não travavam o envio
   * porque `ngOnInit` os pré-preenche. Este teste apaga os dois: se eles
   * voltarem a ser campos meramente escondidos, o formulário fica inválido e
   * nenhuma requisição sai — com o usuário olhando para uma tela sem nenhum
   * campo em vermelho.
   */
  it('no cartão, competência e vencimento saem do formulário — vazios não travam o envio', () => {
    preencher('4');
    form().patchValue({ dueDate: '', competenceMonth: '' });
    fixture.detectChanges();

    // Fora da tela de verdade, não só invisíveis.
    expect(query('#tx-due')).toBeNull();
    expect(query('#tx-competence')).toBeNull();
    // E fora da validação: desabilitado não conta para `form.invalid`.
    expect(form().controls['dueDate'].disabled).toBe(true);
    expect(form().controls['competenceMonth'].disabled).toBe(true);
    expect(form().valid).toBe(true);

    (fixture.componentInstance as unknown as { submit(): void }).submit();
    const request = http.expectOne(`${environment.apiUrl}/transactions/card-purchase`);
    expect((request.request.body as Record<string, unknown>)['dueDate']).toBeUndefined();
    request.flush([]);
  });

  it('voltar para conta de caixa devolve os dois campos à tela e à validação', () => {
    preencher('4');
    expect(query('#tx-due')).toBeNull();

    form().patchValue({ accountId: '1' });
    fixture.detectChanges();

    expect(query('#tx-due')).not.toBeNull();
    expect(query('#tx-competence')).not.toBeNull();
    expect(form().controls['dueDate'].disabled).toBe(false);
  });

  it('no cartão o tipo é compra ou ESTORNO, com o nome do estorno na tela', () => {
    preencher('4');

    const opcoes = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('#tx-type option'),
    ).map((option) => (option.textContent ?? '').trim());
    // "Receita" não existe no cartão: o que volta é dinheiro que já foi gasto ali.
    expect(opcoes).toEqual(['Compra', 'Estorno']);
  });

  it('o estorno explica que é lançamento novo e que cai pela data dele', () => {
    preencher('4');
    escolherTipo('INCOME');

    // Medido na produção: o estorno NÃO cai na fatura aberta, e sim na fatura
    // da data dele — a tela precisa dizer isso onde ele é lançado.
    expect(text()).toContain('lançamento novo');
    expect(text()).toContain('data do estorno');
    expect(text()).toContain('Data do estorno');
    expect(text()).toContain('negativa');
  });

  it('manda o estorno como INCOME para /card-purchase, com a data como purchaseDate', () => {
    preencher('4');
    escolherTipo('INCOME');
    form().patchValue({ categoryId: '3' });
    fixture.detectChanges();
    (fixture.componentInstance as unknown as { submit(): void }).submit();

    const request = http.expectOne(`${environment.apiUrl}/transactions/card-purchase`);
    const body = request.request.body as Record<string, unknown>;
    expect(body['type']).toBe('INCOME');
    expect(body['purchaseDate']).toBe('2026-08-26');
    // Categoria de RECEITA: com a de despesa a API responde 400, e a tela só
    // oferece as do tipo certo para que esse 400 não chegue ao usuário.
    expect(body['categoryId']).toBe(3);
    expect(typeof body['categoryId']).toBe('number');
    request.flush([]);
  });

  it('estorno não é parcelado, e não herda o "Parcelar" marcado da compra', () => {
    preencher('4');
    const component = fixture.componentInstance as unknown as {
      toggleInstallments(): void;
      submit(): void;
    };
    component.toggleInstallments();
    fixture.detectChanges();
    expect(text()).toContain('Parcelar');

    escolherTipo('INCOME');
    form().patchValue({ categoryId: '3' });
    fixture.detectChanges();

    // O campo some da tela E o parcelamento é desligado: a API ACEITA estorno
    // parcelado (medido), e herdá-lo partiria a devolução em várias faturas.
    expect(text()).not.toContain('Parcelar');
    component.submit();
    const request = http.expectOne(`${environment.apiUrl}/transactions/card-purchase`);
    expect((request.request.body as Record<string, unknown>)['installmentTotal']).toBeUndefined();
    request.flush([]);
  });

  it('só oferece categoria de receita quando o tipo é estorno', () => {
    preencher('4');
    escolherTipo('INCOME');

    const categorias = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('#tx-category option'),
    ).map((option) => (option.textContent ?? '').trim());
    expect(categorias).toContain('Reembolso');
    expect(categorias).not.toContain('Casa');
  });
});

/**
 * "JÁ PAGUEI / JÁ RECEBI" — registrar o que já aconteceu numa operação só.
 *
 * Tudo nascia PENDENTE, e o saldo só se move com o que está pago. Medido na
 * produção em 30/08/2026: um salário com vencimento HOJE entrava e ficava
 * fora do saldo, e a única saída era achar a linha na lista para clicar em
 * "Pagar" — duas operações, em dois lugares, para o caso mais comum de todos.
 *
 * `POST /transactions` RECUSA `paidAt` e `status` com 400 "property ... should
 * not exist" (medido), então nascer pago são duas requisições: a criação e
 * `PATCH /transactions/:id/pay`.
 */
describe('TransactionFormComponent · já paguei / já recebi', () => {
  let fixture: ComponentFixture<TransactionFormComponent>;
  let http: HttpTestingController;

  const HOJE = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const MES = HOJE.slice(0, 7);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(TransactionFormComponent);
    fixture.componentRef.setInput('mode', 'create');
    fixture.componentRef.setInput('month', MES);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http
      .match((r) => r.url === `${environment.apiUrl}/categories`)
      .forEach((r) => r.flush(CATEGORIAS));
    http
      .match((r) => r.url === `${environment.apiUrl}/accounts`)
      .forEach((r) => r.flush([CONTA, CARTAO]));
    fixture.detectChanges();
  });

  function comp() {
    return fixture.componentInstance as unknown as {
      form: {
        patchValue(value: Record<string, unknown>): void;
        controls: Record<string, { disabled: boolean; value: unknown; setValue(v: unknown): void }>;
      };
      purchaseDate: { setValue(value: string): void };
      submit(): void;
      toggleInstallments(): void;
    };
  }

  function preencher(accountId: string, dueDate = HOJE): void {
    comp().form.patchValue({
      description: 'Salário',
      categoryId: '2',
      accountId,
      amount: '7200,00',
      dueDate,
      competenceMonth: MES,
    });
    comp().purchaseDate.setValue(HOJE);
    fixture.detectChanges();
  }

  const caixa = () =>
    (fixture.nativeElement as HTMLElement).querySelector('#tx-settle') as HTMLInputElement | null;

  it('nasce PAGO quando a caixa está marcada — uma chamada, não duas', () => {
    preencher('1');
    expect(caixa()?.checked).toBe(true);

    comp().submit();
    const req = http.expectOne(`${environment.apiUrl}/transactions`);
    // Sem `paidAt` o lançamento fica fora do saldo e a pessoa precisa achar a
    // linha na lista para marcar — as duas operações que isto elimina.
    expect(typeof (req.request.body as Record<string, unknown>)['paidAt']).toBe('string');
    req.flush([{ id: 90, status: 'PAID' }]);

    // E não há segunda chamada que possa falhar sozinha.
    http.expectNone(`${environment.apiUrl}/transactions/90/pay`);
  });

  it('TESTE PELO NEGATIVO: desmarcada, NÃO marca como paga', () => {
    // O lançamento agendado precisa continuar podendo nascer pendente — senão
    // a caixa deixa de ser escolha e vira comportamento fixo.
    preencher('1');
    const box = caixa()!;
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    comp().submit();
    http.expectOne(`${environment.apiUrl}/transactions`).flush([{ id: 90, status: 'PENDING' }]);

    http.expectNone(`${environment.apiUrl}/transactions/90/pay`);
  });

  it('TESTE PELO NEGATIVO: vencimento no futuro nasce DESMARCADA', () => {
    // O padrão sai da data, não de uma preferência: o que ainda não venceu não
    // pode nascer pago só porque o padrão era conveniente para o caso comum.
    const futuro = `${MES}-28`;
    preencher('1', futuro > HOJE ? futuro : '2027-12-01');

    expect(caixa()?.checked).toBe(false);

    comp().submit();
    http.expectOne(`${environment.apiUrl}/transactions`).flush([{ id: 90, status: 'PENDING' }]);
    http.expectNone(`${environment.apiUrl}/transactions/90/pay`);
  });

  it('TESTE PELO NEGATIVO: no cartão a caixa não existe e nada é marcado', () => {
    // A compra no cartão JÁ NASCE PAGA, uma linha por parcela. Oferecer a caixa
    // sugeriria que sem ela a compra ficaria pendente.
    preencher('4');

    expect(caixa()).toBeNull();
    expect(comp().form.controls['settleNow'].disabled).toBe(true);

    comp().submit();
    const req = http.expectOne(`${environment.apiUrl}/transactions/card-purchase`);
    // A rota do cartão nem aceita o campo: a compra já nasce paga.
    expect((req.request.body as Record<string, unknown>)['paidAt']).toBeUndefined();
    req.flush([{ id: 91, status: 'PAID' }]);
  });

  it('TESTE PELO NEGATIVO: com parcelamento a caixa sai, e nenhuma parcela é quitada', () => {
    // "Já paguei" sobre doze parcelas quitaria um ano de dívida futura de uma
    // vez. O controle desabilitado sai do `value`: não há como o envio levar
    // uma escolha que a tela não ofereceu.
    preencher('1');
    comp().toggleInstallments();
    fixture.detectChanges();

    expect(caixa()).toBeNull();
    expect(comp().form.controls['settleNow'].disabled).toBe(true);

    comp().submit();
    const req = http.expectOne(`${environment.apiUrl}/transactions`);
    const body = req.request.body as Record<string, unknown>;
    // A API RECUSA `paidAt` com `installmentTotal > 1` (400). A guarda da tela
    // e a da API descrevem a mesma regra, e é por isso que esse 400 não chega
    // ao usuário.
    expect(body['paidAt']).toBeUndefined();
    expect(body['installmentTotal']).toBe(2);
    req.flush([
      { id: 92, status: 'PENDING' },
      { id: 93, status: 'PENDING' },
    ]);
  });

  /**
   * A JANELA DEIXOU DE EXISTIR, e é isto que este teste prova. Antes a
   * criação e a marcação eram duas requisições, a segunda podia falhar
   * sozinha, e salvar de novo tinha de retomar do meio para não gravar um
   * segundo lançamento — um mecanismo inteiro para uma janela que a API
   * fechou. Com `paidAt` no corpo, ou nasce como foi pedido ou não nasce.
   */
  it('TESTE PELO NEGATIVO: falha na criação não deixa nada gravado pela metade', () => {
    preencher('1');
    comp().submit();
    http
      .expectOne(`${environment.apiUrl}/transactions`)
      .flush({ message: 'caiu' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    // Nenhuma marcação em separado foi tentada: não há linha órfã possível.
    http.expectNone((r) => r.url.includes('/pay'));

    // E a nova tentativa é uma criação inteira, não a metade que faltava.
    comp().submit();
    const retry = http.expectOne(`${environment.apiUrl}/transactions`);
    expect(typeof (retry.request.body as Record<string, unknown>)['paidAt']).toBe('string');
  });
});
