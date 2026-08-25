import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { CardInvoice } from '../../../core/models/account.models';
import { InvoicesComponent } from './invoices.component';

const CARTAO = {
  id: 'card-1',
  name: 'Nubank',
  type: 'CREDIT_CARD',
  closingDay: 25,
  dueDay: 5,
  initialBalance: '0.00',
  initialDate: '2026-08-01',
  paidIncome: '0.00',
  paidExpense: '1200.00',
  transfersIn: '0.00',
  transfersOut: '0.00',
  currentBalance: '-1200.00',
  disregardedBeforeInitialDate: { count: 0, net: '0.00' },
  archivedAt: null,
};

function invoice(overrides: Partial<CardInvoice> = {}): CardInvoice {
  return {
    accountId: 'card-1',
    accountName: 'Nubank',
    referenceMonth: '2026-10-01',
    closingDate: '2026-09-25',
    dueDate: '2026-10-05',
    closed: false,
    convention: {
      identifiedBy: 'A fatura é identificada pelo mês em que VENCE',
      closingRule: 'Compra no próprio dia do fechamento entra NESTA fatura',
      isNot:
        'Não é o mês em que a fatura fecha: com fechamento 25 e vencimento 5, a fatura de outubro fechou em 25/09',
    },
    purchases: '100.00',
    refunds: '0.00',
    total: '100.00',
    paid: '0.00',
    remaining: '100.00',
    items: [
      {
        id: 'tx-1',
        description: 'Geladeira',
        type: 'EXPENSE',
        amount: '100.00',
        purchaseDate: '2026-08-26',
        categoryName: 'Casa',
        installmentNumber: 1,
        installmentTotal: 12,
      },
    ],
    ...overrides,
  };
}

describe('InvoicesComponent', () => {
  let fixture: ComponentFixture<InvoicesComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(InvoicesComponent);
    http = TestBed.inject(HttpTestingController);
  });

  /** `YYYY-MM-01` de N meses, do mais novo para o mais antigo, como a API manda. */
  function meses(total: number): string[] {
    return Array.from({ length: total }, (_, index) => monthFromToday(1 - index));
  }

  /** Mês corrente da máquina, em `YYYY-MM-01` — deslocado por `offset` meses. */
  function monthFromToday(offset: number): string {
    const today = new Date();
    const date = new Date(Date.UTC(today.getFullYear(), today.getMonth() + offset, 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-01`;
  }

  /** O mês que a tela pediu — ela não pede mais o primeiro da lista. */
  let requested = '';

  function render(months = [monthFromToday(1), monthFromToday(0)], data = invoice()): string {
    fixture.detectChanges();
    http.match((r) => r.url === `${environment.apiUrl}/accounts`).forEach((r) => r.flush([CARTAO]));
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/accounts/card-1/invoices`).flush(months);
    fixture.detectChanges();
    const call = http.expectOne((r) =>
      r.url.startsWith(`${environment.apiUrl}/accounts/card-1/invoices/`),
    );
    requested = call.request.url.split('/').pop() ?? '';
    call.flush({ ...data, referenceMonth: `${requested}-01` });
    fixture.detectChanges();
    // O `Intl` separa "R$" do número com espaço não-quebrável, e a variante
    // muda entre versões do Node — normalizar qualquer espaço evita um teste
    // que falha por causa do separador, não do conteúdo.
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
  }

  it('mostra a dívida e a fatura lado a lado, e explica por que diferem', () => {
    // Os dois números estão certos: 1.200 é o limite já comprometido, 100 é a
    // parcela desta fatura. Esconder um do outro faz parecer erro de conta.
    const text = render();

    expect(text).toContain('Dívida no cartão');
    expect(text).toContain('R$ 1.200,00');
    expect(text).toContain('Fatura de');
    expect(text).toContain('R$ 100,00');
    expect(text).toContain('compromete o limite');
    expect(text).toContain('apenas a parcela do mês');
  });

  it('renderiza a convenção que a API mandou, sem reescrever', () => {
    const text = render();

    expect(text).toContain('A fatura é identificada pelo mês em que VENCE');
    expect(text).toContain('Não é o mês em que a fatura fecha');
    expect(text).toContain('Compra no próprio dia do fechamento entra NESTA fatura');
  });

  it('paga a fatura com a competência VINDA DA FATURA, não digitada', () => {
    render();

    const component = fixture.componentInstance as unknown as {
      payFrom: { set(value: string): void };
      pay(): void;
    };
    component.payFrom.set('conta-1');
    component.pay();

    const request = http.expectOne(`${environment.apiUrl}/transactions/transfer`);
    const body = request.request.body as Record<string, string>;

    // O vínculo com a fatura é a competência, e ela é convenção de service:
    // um mês errado quitaria outra fatura em silêncio.
    expect(body['competenceDate']).toBe(`${requested}-01`);
    expect(body['toAccountId']).toBe('card-1');
    expect(body['fromAccountId']).toBe('conta-1');
    expect(body['amount']).toBe('100.00');
    request.flush({ id: 'tr-1' });
  });

  /**
   * CORTE NA FAIXA DE MESES. A lista cresce um item por mês para sempre: uma
   * compra em 12x abre doze meses de uma vez, e anos de histórico virariam uma
   * parede de botões empurrando a fatura para fora da tela.
   */
  it('mostra os doze meses mais recentes e DIZ quantos ficaram de fora', () => {
    const text = render(meses(30));

    const botoes = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.months .month'),
    );
    expect(botoes).toHaveLength(12);
    // O corte nunca é silencioso: sem o número, a tela pareceria dizer que não
    // existe fatura mais antiga.
    expect(text).toContain('Mais 18 meses anteriores');
  });

  it('o botão traz os anteriores aos poucos, e some quando acabam', () => {
    render(meses(20));

    const mais = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.months button'),
    ).find((button) => (button.textContent ?? '').includes('anteriores')) as HTMLElement;
    mais.click();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.months .month')).toHaveLength(
      20,
    );
    expect((fixture.nativeElement as HTMLElement).textContent ?? '').not.toContain('anteriores');
  });

  it('com poucos meses não aparece corte nenhum', () => {
    const text = render(meses(3));

    expect((fixture.nativeElement as HTMLElement).querySelectorAll('.months .month')).toHaveLength(
      3,
    );
    expect(text).not.toContain('anteriores');
  });

  /**
   * ESTORNO MAIOR QUE AS COMPRAS — medido na produção em 24/08/2026: `total` e
   * `remaining` voltam NEGATIVOS. Sem esta guarda a tela ofereceria pagar a
   * fatura e mandaria uma transferência de valor negativo para o cartão.
   */
  it('fatura negativa por estorno não oferece pagamento, e explica que é crédito', () => {
    const text = render(
      ['2026-10-01'],
      invoice({ refunds: '110.00', total: '-10.00', remaining: '-10.00' }),
    );

    expect(text).toContain('Nada a pagar');
    expect(text).toContain('crédito a seu favor');
    expect(text).not.toContain('Pagar esta fatura');
  });

  it('fatura zerada também não oferece pagamento', () => {
    const text = render(['2026-10-01'], invoice({ paid: '100.00', remaining: '0.00' }));

    expect(text).toContain('Nada a pagar');
    expect(text).not.toContain('Pagar esta fatura');
  });

  /**
   * QUAL FATURA ABRE — e por que não é a primeira da lista.
   *
   * `GET /invoices` devolve do mais novo para o mais antigo, e o mais novo é a
   * ÚLTIMA PARCELA de qualquer parcelamento em aberto. Com uma compra em 12x a
   * tela abria na fatura do ano seguinte: o defeito piorava justamente com o
   * parcelamento longo, que é quando o cartão mais precisa ser acompanhado.
   */
  it('abre na fatura CORRENTE, não na mais distante do parcelamento', () => {
    // Doze meses à frente (as parcelas) e dois para trás.
    const comParcelamento = Array.from({ length: 15 }, (_, index) => monthFromToday(12 - index));
    render(comParcelamento);

    // A asserção é sobre a PROPRIEDADE, não sobre um mês fixo: o teste roda em
    // qualquer data, e antes do dia 5 a fatura corrente é a do próprio mês.
    // O que nunca pode voltar é abrir na última parcela.
    expect(requested).not.toBe(comParcelamento[0].slice(0, 7));
    // Ainda não venceu: o vencimento é dia 5 (o `dueDay` do cartão de teste).
    const hoje = new Date();
    const iso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
    expect(`${requested}-05` >= iso).toBe(true);
    // E é vizinha do mês corrente, não de um ano à frente.
    expect([monthFromToday(0).slice(0, 7), monthFromToday(1).slice(0, 7)]).toContain(requested);
  });

  it('sem fatura futura, abre na mais recente que existe', () => {
    render([monthFromToday(-1), monthFromToday(-2)]);

    expect(requested).toBe(monthFromToday(-1).slice(0, 7));
  });

  it('mostra as datas em pt-BR, e não no ISO cru da API', () => {
    const text = render(undefined, invoice({ closingDate: '2026-09-25', dueDate: '2026-10-05' }));

    expect(text).toContain('25/09/2026');
    expect(text).toContain('05/10/2026');
    expect(text).not.toContain('2026-09-25');
  });

  it('mostra a dívida do cartão em POSITIVO, como a Início', () => {
    // O saldo da conta de cartão é negativo porque é dívida; sob o rótulo
    // "Dívida no cartão" isso lia como crédito, e a Início mostra o mesmo
    // número positivo.
    const text = render();

    expect(text).toContain('Dívida no cartão');
    expect(text).toContain('R$ 1.200,00');
    expect(text).not.toContain('-R$ 1.200,00');
  });

  /**
   * Como `render`, mas com o cartão dado — os casos abaixo dependem do
   * `currentBalance` e do `disregardedBeforeInitialDate` dele.
   */
  function renderComCartao(card: Record<string, unknown>, data = invoice()): string {
    fixture.detectChanges();
    http.match((r) => r.url === `${environment.apiUrl}/accounts`).forEach((r) => r.flush([card]));
    fixture.detectChanges();
    http
      .expectOne(`${environment.apiUrl}/accounts/card-1/invoices`)
      .flush([monthFromToday(1), monthFromToday(0)]);
    fixture.detectChanges();
    const call = http.expectOne((r) =>
      r.url.startsWith(`${environment.apiUrl}/accounts/card-1/invoices/`),
    );
    const month = call.request.url.split('/').pop() ?? '';
    call.flush({ ...data, referenceMonth: `${month}-01` });
    fixture.detectChanges();
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
  }

  /**
   * A COMPARAÇÃO DÍVIDA × FATURA, LIDA NA TELA.
   *
   * A frase "por isso este número é menor que a dívida" era escrita direto no
   * template, sem comparar nada. Na produção ela apareceu sob uma dívida de
   * R$ 0,00 ao lado de uma fatura de R$ 455,00 — dizendo que 455 era o menor
   * dos dois. Método existir não prova que a tela usa; o que prova é ler o
   * texto renderizado.
   */
  describe('dívida × fatura', () => {
    it('caso comum: a fatura é MENOR que a dívida e a tela diz isso', () => {
      const text = renderComCartao(CARTAO);

      expect(text).toContain('menor que a dívida');
      expect(text).not.toContain('igual à dívida');
      expect(text).not.toContain('MAIOR que a dívida');
    });

    it('dívida zerada por corte de data: a tela NÃO diz que a fatura é a menor', () => {
      // O caso medido na produção em 25/08/2026: as compras são anteriores ao
      // `initialDate` do cartão, ficam fora da dívida e dentro da fatura.
      const text = renderComCartao({
        ...CARTAO,
        initialDate: '2026-08-24',
        paidExpense: '0.00',
        currentBalance: '0.00',
        disregardedBeforeInitialDate: { count: 4, net: '-535.00' },
      });

      // TESTE PELO NEGATIVO: a frase falsa não pode estar na tela.
      expect(text).not.toContain('menor que a dívida');
      expect(text).toContain('MAIOR que a dívida');
      expect(text).toContain('parece erro e não é');
    });

    it('igualdade: nenhuma das duas frases servia, e agora há uma', () => {
      const text = renderComCartao(
        { ...CARTAO, paidExpense: '100.00', currentBalance: '-100.00' },
        invoice({ total: '100.00' }),
      );

      expect(text).toContain('igual à dívida');
      expect(text).not.toContain('menor que a dívida');
      expect(text).not.toContain('MAIOR que a dívida');
    });

    it('a escala da API não conta como diferença', () => {
      // "-100.00" contra "100.0000": mesmo número, escalas diferentes. Uma
      // comparação por texto cru diria que são diferentes.
      const text = renderComCartao(
        { ...CARTAO, paidExpense: '100.00', currentBalance: '-100.00' },
        invoice({ total: '100.0000' }),
      );

      expect(text).toContain('igual à dívida');
    });
  });

  describe('o que a dívida não contou', () => {
    it('mostra a linha do desconsiderado, com contagem e valor', () => {
      const text = renderComCartao({
        ...CARTAO,
        initialDate: '2026-08-24',
        currentBalance: '0.00',
        disregardedBeforeInitialDate: { count: 4, net: '-535.00' },
      });

      expect(text).toContain('4 compra(s) paga(s) são anteriores a');
      expect(text).toContain('24/08/2026');
      // Quantia, não saldo: sai POSITIVA, embora a API mande "-535.00".
      expect(text).toContain('R$ 535,00');
      expect(text).not.toContain('-R$ 535,00');
    });

    it('TESTE PELO NEGATIVO: sem desconsiderado, a linha não aparece', () => {
      // Contar um corte que não houve seria inventar uma razão para uma
      // diferença que não existe.
      const text = renderComCartao(CARTAO);

      expect(text).not.toContain('ficam de fora desta dívida');
      expect(text).not.toContain('compra(s) paga(s) são anteriores a');
    });
  });
});
