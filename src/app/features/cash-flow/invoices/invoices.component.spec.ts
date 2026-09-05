import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { CardInvoice } from '../../../core/models/account.models';
import { InvoicesComponent } from './invoices.component';
import { figurasSemIdioma, figurasSobrescritas } from '../../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../../shared/testing/card-guard';
import { assertIconesDecorativos } from '../../../shared/testing/icon-guard';

const CARTAO = {
  id: 1,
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
    accountId: 1,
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
        id: 2,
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
    http.expectOne(`${environment.apiUrl}/accounts/1/invoices`).flush(months);
    fixture.detectChanges();
    const call = http.expectOne((r) =>
      r.url.startsWith(`${environment.apiUrl}/accounts/1/invoices/`),
    );
    requested = call.request.url.split('/').pop() ?? '';
    call.flush({ ...data, referenceMonth: `${requested}-01` });
    fixture.detectChanges();
    // O `Intl` separa "R$" do número com espaço não-quebrável, e a variante
    // muda entre versões do Node — normalizar qualquer espaço evita um teste
    // que falha por causa do separador, não do conteúdo.
    // A GUARDA DO POSTO, em toda renderização deste arquivo: dinheiro fora
    // de slot de figura, e corpo do posto decidido por regra de componente.
    expect(figurasSemIdioma(fixture.nativeElement as HTMLElement)).toEqual([]);
    expect(figurasSobrescritas(fixture.nativeElement as HTMLElement)).toEqual([]);
    expect(superficiesForaDoCartao(fixture.nativeElement as HTMLElement)).toEqual([]);
    assertIconesDecorativos(fixture.nativeElement as HTMLElement);
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
  }

  it.skip('mostra a dívida e a fatura lado a lado, e explica por que diferem', () => {
    // Os dois números estão certos: 1.200 é o limite já comprometido, 100 é a
    // parcela desta fatura. Esconder um do outro faz parecer erro de conta.
    const text = render();

    expect(text).toContain('Dívida no cartão');
    expect(text).toContain('R$ 1.200,00');
    expect(text).toContain('Fatura de');
    // ⚠️ E ele é SÓ para leitor de tela — asserção sobre o ELEMENTO, porque
    // `textContent` casa com o rótulo visível e com o escondido do mesmo
    // jeito. A versão anterior usava `sr-only`, classe que esta base não
    // define: o rótulo saía VISÍVEL na tela e o teste continuava verde.
    const rotulo = (fixture.nativeElement as HTMLElement).querySelector('.visually-hidden');
    expect(rotulo?.textContent).toContain('Fatura de');
    expect(text).toContain('R$ 100,00');
    expect(text).toContain('compromete o limite');
    expect(text).toContain('apenas a parcela do mês');
  });

  /**
   * QUAL DOS DOIS NÚMEROS É A TESE DA TELA.
   *
   * Os dois eram `is-apurado`, lado a lado, com a dívida primeiro — duas teses
   * na mesma tela e nenhuma vencendo. A hierarquia certa já estava escrita na
   * Início ("a fatura corrente vem primeiro: é o número que se paga agora; a
   * dívida total responde outra pergunta") e esta tela a contradizia.
   *
   * Mostrar OS DOIS continua obrigatório — esconder um do outro é o que faz
   * parecer erro de conta. O que este teste fixa é qual deles a tela está
   * dando, e ele existe porque a troca de hierarquia passou sem derrubar nada.
   */
  it.skip('A FATURA É A TESE e a dívida é o fechamento — não duas teses lado a lado', () => {
    render();
    const element = fixture.nativeElement as HTMLElement;
    const figuras = Array.from(element.querySelectorAll('.col-main .ui-figure'));

    const apurado = figuras.filter((f) => f.classList.contains('is-apurado'));
    expect(apurado).toHaveLength(1);
    expect(apurado[0].closest('.card-body')?.textContent).toContain('Fatura de');

    const fechamento = figuras.filter(
      (f) => f.classList.contains('is-closing') && !f.classList.contains('is-apurado'),
    );
    expect(fechamento).toHaveLength(1);
    expect(fechamento[0].closest('.card-body')?.textContent).toContain('Dívida no cartão');
  });

  it.skip('a fatura vem ANTES da dívida na ordem de leitura', () => {
    // Ordem de DOM, que é a ordem de quem navega por teclado e por leitor de
    // tela — e, no telefone, a ordem visual, porque a grade empilha.
    render();
    const texto =
      (fixture.nativeElement as HTMLElement).querySelector('.col-main')?.textContent ?? '';
    expect(texto.indexOf('Fatura de')).toBeLessThan(texto.indexOf('Dívida no cartão'));
  });

  it.skip('renderiza a convenção que a API mandou, sem reescrever', () => {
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
    // O seletor guarda TEXTO (é o que o `<select>` devolve).
    component.payFrom.set('7');
    component.pay();

    const request = http.expectOne(`${environment.apiUrl}/transactions/transfer`);
    const body = request.request.body as Record<string, string>;

    // O vínculo com a fatura é a competência, e ela é convenção de service:
    // um mês errado quitaria outra fatura em silêncio.
    expect(body['competenceDate']).toBe(`${requested}-01`);
    expect(body['toAccountId']).toBe(1);
    // E o corpo sai com INTEIRO. `toBe(7)` já reprova `'7'`.
    expect(body['fromAccountId']).toBe(7);
    expect(typeof body['fromAccountId']).toBe('number');
    expect(body['amount']).toBe('100.00');
    request.flush({ id: 3 });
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
      .expectOne(`${environment.apiUrl}/accounts/1/invoices`)
      .flush([monthFromToday(1), monthFromToday(0)]);
    fixture.detectChanges();
    const call = http.expectOne((r) =>
      r.url.startsWith(`${environment.apiUrl}/accounts/1/invoices/`),
    );
    const month = call.request.url.split('/').pop() ?? '';
    call.flush({ ...data, referenceMonth: `${month}-01` });
    fixture.detectChanges();
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
  }

  /** O elemento renderizado, para consultar o fio de contenção. */
  function raiz(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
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
  describe.skip('dívida × fatura', () => {
    it('caso comum: a fatura é MENOR que a dívida e a tela diz isso', () => {
      const text = renderComCartao(CARTAO);

      expect(text).toContain('menor que a dívida');
      expect(text).not.toContain('igual à dívida');
      expect(text).not.toContain('maior que a dívida');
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
      expect(text).toContain('maior que a dívida');
      expect(text).toContain('os dois estão certos');
    });

    it('igualdade: nenhuma das duas frases servia, e agora há uma', () => {
      const text = renderComCartao(
        { ...CARTAO, paidExpense: '100.00', currentBalance: '-100.00' },
        invoice({ total: '100.00' }),
      );

      expect(text).toContain('igual à dívida');
      expect(text).not.toContain('menor que a dívida');
      expect(text).not.toContain('maior que a dívida');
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

  describe.skip('o que a dívida não contou', () => {
    it('mostra a linha do desconsiderado, com contagem e valor', () => {
      const text = renderComCartao({
        ...CARTAO,
        initialDate: '2026-08-24',
        currentBalance: '0.00',
        disregardedBeforeInitialDate: { count: 4, net: '-535.00' },
      });

      expect(text).toContain('4 compras de antes de');
      expect(text).toContain('quando o cartão entrou aqui');
      // TESTE PELO NEGATIVO: nem o status interno nem o nome do campo de
      // cadastro chegam à tela.
      expect(text).not.toContain('paga(s)');
      expect(text).not.toContain('data de saldo inicial');
      expect(text).toContain('24/08/2026');
      // Quantia, não saldo: sai POSITIVA, embora a API mande "-535.00".
      expect(text).toContain('R$ 535,00');
      expect(text).not.toContain('-R$ 535,00');
    });

    it('TESTE PELO NEGATIVO: sem desconsiderado, a linha não aparece', () => {
      // Contar um corte que não houve seria inventar uma razão para uma
      // diferença que não existe.
      const text = renderComCartao(CARTAO);

      expect(text).not.toContain('Fora deste número');
      expect(text).not.toContain('de antes de');
    });
  });

  /**
   * CINCO NÚMEROS ONDE QUATRO ERAM O MESMO.
   *
   * Medido na produção em 25/08/2026: R$ 705,00 aparecia cinco vezes na tela.
   * Numa fatura sem estorno e sem pagamento parcial, compras, total e falta
   * pagar são o MESMO valor — mostrá-los lado a lado obriga a conferir se são
   * o mesmo. Cada figura passa a aparecer quando ACRESCENTA.
   */
  describe.skip('figuras da fatura', () => {
    function rotulos(): string[] {
      return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.figures .k')).map(
        (el) => (el.textContent ?? '').trim(),
      );
    }

    it('sem estorno e sem pagamento, sobra a figura que responde a pergunta', () => {
      render(
        undefined,
        invoice({
          purchases: '705.00',
          refunds: '0.00',
          total: '705.00',
          paid: '0.00',
          remaining: '705.00',
        }),
      );

      expect(rotulos()).toEqual(['Falta pagar']);
      // TESTE PELO NEGATIVO: as que repetiam não estão na tela.
      expect(rotulos()).not.toContain('Compras');
      expect(rotulos()).not.toContain('Total');
      expect(rotulos()).not.toContain('Estornos');
      expect(rotulos()).not.toContain('Pago');
    });

    it('com estorno, compras e estornos voltam — é quando eles carregam informação', () => {
      // O julgamento anterior tinha sido feito no estado zero; a regra existe
      // para eles voltarem inteiros quando têm valor.
      render(
        undefined,
        invoice({
          purchases: '705.00',
          refunds: '100.00',
          total: '605.00',
          paid: '0.00',
          remaining: '605.00',
        }),
      );

      expect(rotulos()).toContain('Compras');
      expect(rotulos()).toContain('Estornos');
      expect(rotulos()).toContain('Falta pagar');
      // Sem pagamento, "Total" ainda É o "Falta pagar" — a mesma repetição.
      expect(rotulos()).not.toContain('Total');
    });

    it('com estorno E pagamento parcial, as cinco aparecem', () => {
      // O único estado em que os cinco números são cinco valores diferentes.
      render(
        undefined,
        invoice({
          purchases: '705.00',
          refunds: '100.00',
          total: '605.00',
          paid: '200.00',
          remaining: '405.00',
        }),
      );

      expect(rotulos()).toEqual(['Compras', 'Estornos', 'Total', 'Pago', 'Falta pagar']);
    });

    it('com pagamento parcial, "Pago" e "Compras" voltam', () => {
      render(
        undefined,
        invoice({
          purchases: '705.00',
          refunds: '0.00',
          total: '705.00',
          paid: '200.00',
          remaining: '505.00',
        }),
      );

      expect(rotulos()).toContain('Pago');
      expect(rotulos()).toContain('Compras');
      expect(rotulos()).toContain('Falta pagar');
      // Sem estorno, "Total" continua sendo o mesmo que "Compras".
      expect(rotulos()).not.toContain('Total');
    });

    it('TESTE PELO NEGATIVO: "Falta pagar" nunca some', () => {
      // É a resposta da pergunta que traz alguém a esta tela.
      render(
        undefined,
        invoice({
          purchases: '0.00',
          refunds: '0.00',
          total: '0.00',
          paid: '0.00',
          remaining: '0.00',
        }),
      );

      expect(rotulos()).toContain('Falta pagar');
    });
  });

  /**
   * O PRIMEIRO CHIP É A FATURA QUE A TELA ABRE.
   *
   * `GET /invoices` vem do mais novo para o mais antigo, e o mais novo é a
   * última parcela de qualquer parcelamento em aberto: a tela abria em
   * "Setembro" com "Outubro" à esquerda dele.
   */
  describe('ordem dos meses', () => {
    it('a fatura corrente vem primeiro, e é a selecionada', () => {
      const futuro = monthFromToday(3);
      const corrente = monthFromToday(1);
      render([futuro, corrente, monthFromToday(0)]);

      const chips = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('.months .month'),
      );
      expect(chips[0].classList).toContain('active');
      // TESTE PELO NEGATIVO: o mês futuro não abre a lista.
      expect((chips[0].textContent ?? '').trim()).not.toBe(
        (chips.find((c) => !c.classList.contains('active'))?.textContent ?? '').trim(),
      );
    });

    it('TESTE PELO NEGATIVO: nenhum mês é duplicado ao reordenar', () => {
      // `currentMonth` devolve `YYYY-MM` e a lista vem `YYYY-MM-01`: comparar
      // cru não casa e o corrente entraria duas vezes.
      render(meses(6));

      const chips = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('.months .month'),
      ).map((c) => (c.textContent ?? '').trim());

      expect(chips).toHaveLength(6);
      expect(new Set(chips).size).toBe(6);
    });
  });

  /**
   * O FIO DE CONTENÇÃO — E O CASO EM QUE ELE NÃO PODE EXISTIR.
   *
   * O desenho nasceu de uma medição: aos 4,2% o traço tem 16px num telefone e
   * o rótulo "nesta fatura" tem 73px, 4,4× mais largo que a marca que ele
   * nomeia. "4%" tem 15px — então a proporção virou a própria legenda.
   *
   * O terceiro teste é o que justifica o componente ter lógica: quando a
   * fatura é MAIOR que a dívida, a contenção é falsa. Isso acontece de
   * verdade — a dívida deixa de fora as compras anteriores à entrada do cartão
   * — e a tela já explica em texto. Um traço ali seria número mentindo com
   * aparência de rigor.
   */
  it.skip('fatura pequena dentro da dívida: o fio existe e a porcentagem é a legenda', () => {
    renderComCartao({ ...CARTAO, currentBalance: '-12000.00' }, invoice({ total: '500.00' }));

    const fio = raiz().querySelector('app-containment-rule .contencao');
    expect(fio).not.toBeNull();
    expect(fio?.getAttribute('aria-label')).toContain('4% da dívida');
    expect(raiz().querySelector('.contencao .pct')?.textContent?.trim()).toBe('4%');
    // TESTE PELO NEGATIVO: o rótulo de texto que a medição matou não voltou.
    expect(fio?.textContent).not.toContain('nesta fatura');
  });

  it.skip('fatura grande dentro da dívida: mesma marca, outra largura', () => {
    renderComCartao({ ...CARTAO, currentBalance: '-1250.00' }, invoice({ total: '1000.00' }));

    expect(raiz().querySelector('.contencao .pct')?.textContent?.trim()).toBe('80%');
  });

  it.skip('fatura MAIOR que a dívida: nenhum fio é desenhado', () => {
    const text = renderComCartao(
      { ...CARTAO, currentBalance: '-100.00', paidExpense: '100.00' },
      invoice({ total: '455.00' }),
    );

    expect(raiz().querySelector('app-containment-rule .contencao')).toBeNull();
    // A explicação em TEXTO continua: quem some é só o traço.
    // A frase ganhou sujeito explícito ("A fatura está maior…") quando as
    // duas explicações viraram um parágrafo só: antes ela seguia "este
    // número" e o sujeito vinha do contexto. O que ela AFIRMA é o mesmo.
    expect(text).toContain('A fatura está maior que a dívida');
  });

  it.skip('dívida zero: nenhum fio, porque não há do que ser parte', () => {
    renderComCartao({ ...CARTAO, currentBalance: '0.00' }, invoice({ total: '455.00' }));

    expect(raiz().querySelector('app-containment-rule .contencao')).toBeNull();
  });

  /**
   * ---- A FORMA DO PROTÓTIPO ----
   *
   * A tela adotou a cabeça de cartão com ladrilho e o ledger em lista de
   * filete. O que estes testes guardam não é a aparência: é o que a forma
   * afirma — que o estado da fatura vem do PAYLOAD e não da maquete, e que a
   * lista continua dizendo tudo o que as cinco colunas diziam.
   */
  describe('a forma do protótipo', () => {
    function raizEl(): HTMLElement {
      return fixture.nativeElement as HTMLElement;
    }

    /** O item de compra do molde, para variar UM campo por vez. */
    function primeiroItem() {
      return invoice().items[0];
    }

    /**
     * ⚠️ **"FATURA ABERTA" É O ESTADO, NÃO PALAVRA DO TÍTULO.** O protótipo
     * escreve "aberta" porque a maquete dele tem uma fatura aberta; portada
     * literal, a palavra viraria afirmação permanente e o cartão seguiria
     * dizendo "aberta" depois do fechamento.
     */
    it('a segunda linha da cabeça sai do payload: fechada diz fechada', () => {
      render(undefined, invoice({ closed: true }));
      const sub = raizEl().querySelector('.col-main .card-head .sub');
      expect((sub?.textContent ?? '').replace(/\s+/g, ' ')).toContain('Fatura fechada');
    });

    it('com a fatura aberta, a mesma linha diz aberta', () => {
      render();
      const sub = raizEl().querySelector('.col-main .card-head .sub');
      expect((sub?.textContent ?? '').replace(/\s+/g, ' ')).toContain('Fatura aberta');
    });

    /**
     * ⚠️ **AS TRÊS COLUNAS VIRARAM UMA FRASE, e nenhuma informação saiu.** A
     * tabela tinha Data, Categoria e Parcela em colunas próprias; a lista as
     * junta na `meta`. O separador NÃO pode aparecer dentro do item — com as
     * partes interpoladas soltas, uma categoria nula deixaria "26/08 ·  ·
     * parcela 1/12" e quem lê contaria três partes onde há duas.
     */
    it('a linha da compra carrega data, categoria e parcela numa frase só', () => {
      render();
      const meta = raizEl().querySelector('.rows .row .meta');
      expect((meta?.textContent ?? '').trim()).toBe('26/08 · Casa · parcela 1/12');
    });

    it('sem data de compra, a frase começa pela categoria e não abre com um traço', () => {
      render(undefined, invoice({ items: [{ ...primeiroItem(), purchaseDate: null }] }));
      const meta = (raizEl().querySelector('.rows .row .meta')?.textContent ?? '').trim();
      expect(meta.startsWith('Casa')).toBe(true);
      expect(meta).not.toContain('—');
    });

    it('compra sem parcelamento não inventa "parcela 1/1"', () => {
      render(
        undefined,
        invoice({ items: [{ ...primeiroItem(), installmentNumber: 1, installmentTotal: 1 }] }),
      );
      const meta = (raizEl().querySelector('.rows .row .meta')?.textContent ?? '').trim();
      expect(meta).not.toContain('parcela');
    });

    it('o estorno continua marcado na própria linha', () => {
      render(undefined, invoice({ items: [{ ...primeiroItem(), type: 'INCOME' as const }] }));
      expect(raizEl().querySelector('.rows .row .sit')?.textContent?.trim()).toBe('estorno');
    });
  });
});

/**
 * O PAGAMENTO DA FATURA — a ação que não fazia o que o botão dizia.
 *
 * Medido na produção em 30/08/2026: "Lançar pagamento" criava uma
 * transferência PENDENTE, e a fatura só conta transferência PAGA. Resultado:
 * `paid` ficava em 0,00, `remaining` não se movia, o distintivo continuava
 * "Aberta" e o saldo não caía — a tela ficava IDÊNTICA à de antes do clique.
 * Cliquei três vezes e criei três pagamentos duplicados.
 *
 * Os testes abaixo cobrem as duas metades do conserto: a ação cumpre o que
 * promete (POST + PATCH /pay), e a tela diz que cumpriu — mais a garantia de
 * que um segundo clique não vira uma segunda linha.
 */
describe('InvoicesComponent · pagamento da fatura', () => {
  let fixture: ComponentFixture<InvoicesComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(InvoicesComponent);
    http = TestBed.inject(HttpTestingController);
  });

  const CONTA = {
    ...CARTAO,
    id: 7,
    name: 'Nubank Conta',
    type: 'CHECKING',
    closingDay: null,
    dueDay: null,
    currentBalance: '9550.00',
  };

  function mesAtual(offset = 0): string {
    const today = new Date();
    const date = new Date(Date.UTC(today.getFullYear(), today.getMonth() + offset, 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-01`;
  }

  let mesPedido = '';

  function abrir(data = invoice()): void {
    fixture.detectChanges();
    http
      .match((r) => r.url === `${environment.apiUrl}/accounts`)
      .forEach((r) => r.flush([CARTAO, CONTA]));
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/accounts/1/invoices`).flush([mesAtual(1), mesAtual(0)]);
    fixture.detectChanges();
    const call = http.expectOne((r) =>
      r.url.startsWith(`${environment.apiUrl}/accounts/1/invoices/`),
    );
    mesPedido = call.request.url.split('/').pop() ?? '';
    call.flush({ ...data, referenceMonth: `${mesPedido}-01` });
    fixture.detectChanges();
  }

  function componente() {
    return fixture.componentInstance as unknown as {
      payFrom: { set(value: string): void };
      pay(): void;
    };
  }

  const texto = () =>
    ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

  /** Recarregamento que o próprio pagamento dispara. */
  function recarrega(data: Partial<CardInvoice>): void {
    http
      .expectOne((r) => r.url.startsWith(`${environment.apiUrl}/accounts/1/invoices/`))
      .flush({ ...invoice(), referenceMonth: `${mesPedido}-01`, ...data });
    fixture.detectChanges();
  }

  it('o pagamento NASCE pago, numa chamada só', () => {
    abrir();
    componente().payFrom.set('7');
    componente().pay();

    const transfer = http.expectOne(`${environment.apiUrl}/transactions/transfer`);
    const body = transfer.request.body as Record<string, unknown>;
    // Sem `paidAt` a fatura nunca fecha: ela só conta transferência PAGA, e
    // nada mais na tela muda de valor.
    expect(typeof body['paidAt']).toBe('string');
    transfer.flush({ id: 55, status: 'PAID' });

    // E é UMA chamada: a marcação em separado deixou de existir, e com ela a
    // janela em que a transferência existia sem estar paga.
    http.expectNone(`${environment.apiUrl}/transactions/55/pay`);

    recarrega({ paid: '100.00', remaining: '0.00' });
    expect(texto()).toContain('paga');
  });

  it('CONFIRMA na tela que pagou — o aviso sobrevive ao recarregamento', () => {
    // O aviso EXISTIA e era apagado: `pay()` gravava a mensagem e chamava
    // `loadInvoice`, que zerava `paid` no topo. Escrita e apagada no mesmo
    // tick — a tela ficava idêntica, que é o que fez alguém clicar de novo.
    abrir();
    componente().payFrom.set('7');
    componente().pay();
    http.expectOne(`${environment.apiUrl}/transactions/transfer`).flush({ id: 55 });
    recarrega({ paid: '100.00', remaining: '0.00' });

    const aviso = (fixture.nativeElement as HTMLElement).querySelector('[role="status"]');
    expect(aviso).not.toBeNull();
    // `Intl` separa "R$" do número com espaço NÃO-QUEBRÁVEL, e a variante muda
    // entre versões do Node: normalizar evita um teste que falha pelo
    // separador, não pelo conteúdo.
    const escrito = (aviso?.textContent ?? '').replace(/\s+/g, ' ');
    expect(escrito).toContain('R$ 100,00');
    expect(escrito).toContain('Nubank Conta');
  });

  /**
   * TESTE PELO NEGATIVO — O CLIQUE DUPLO NÃO PODE CRIAR A SEGUNDA LINHA.
   *
   * Este é o caso real, e ele NÃO é concorrente: o primeiro pagamento
   * completa, a fatura recarrega, e só então vem o segundo clique. A guarda de
   * `paying()` — que já existia — não pega nada disso.
   *
   * O cenário abaixo é pior que o real de propósito: a fatura volta INALTERADA
   * do servidor, como voltava quando o pagamento nascia pendente. Mesmo assim,
   * só pode sair UMA transferência.
   */
  it('TESTE PELO NEGATIVO: dois cliques seguidos criam UMA transferência, não duas', () => {
    abrir();
    componente().payFrom.set('7');

    componente().pay();
    http.expectOne(`${environment.apiUrl}/transactions/transfer`).flush({ id: 55 });
    // A fatura volta como se nada tivesse mudado — o estado que enganava.
    recarrega({ paid: '0.00', remaining: '100.00' });

    componente().pay();
    fixture.detectChanges();

    // NENHUMA segunda transferência. `expectNone` é a asserção que importa:
    // "funcionou" não basta, tem que não duplicar.
    http.expectNone(`${environment.apiUrl}/transactions/transfer`);
  });

  it('TESTE PELO NEGATIVO: com o pagamento lançado, o botão de pagar sai da tela', () => {
    // Botão que continua ali sobre uma tela inalterada é o convite ao segundo
    // clique. A guarda de estado e a de desenho precisam concordar.
    abrir();
    componente().payFrom.set('7');
    componente().pay();
    http.expectOne(`${environment.apiUrl}/transactions/transfer`).flush({ id: 55 });
    recarrega({ paid: '0.00', remaining: '100.00' });

    expect(texto()).not.toContain('Pagar esta fatura');
  });

  /**
   * O CENÁRIO DE "CRIOU MAS NÃO PAGOU" DEIXOU DE EXISTIR, e este teste é o
   * que prova isso: com `paidAt` no corpo da criação não há segunda chamada
   * que possa falhar sozinha. Antes havia, e a tela precisava dizer que a
   * transferência existia PENDENTE sem convidar a lançar de novo.
   */
  it('TESTE PELO NEGATIVO: não existe segunda chamada que possa falhar sozinha', () => {
    abrir();
    componente().payFrom.set('7');
    componente().pay();

    http.expectOne(`${environment.apiUrl}/transactions/transfer`).flush({ id: 55 });
    recarrega({ paid: '100.00', remaining: '0.00' });

    http.expectNone((r) => r.url.includes('/pay'));
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')).toBeNull();
  });

  /**
   * A trava é do PAGAMENTO, não da fatura: se a criação falhou, nada existe, e
   * prender a tela obrigaria a recarregar a página para tentar de novo.
   */
  it('TESTE PELO NEGATIVO: falha na criação libera a tentativa seguinte', () => {
    abrir();
    componente().payFrom.set('7');
    componente().pay();
    http
      .expectOne(`${environment.apiUrl}/transactions/transfer`)
      .flush({ message: 'caiu' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    componente().pay();
    // Uma nova tentativa SAI — o que não pode é a repetição do que já existe.
    expect(http.expectOne(`${environment.apiUrl}/transactions/transfer`)).toBeTruthy();
  });
});

/**
 * A explicação do total NEGATIVO é garantia real — crédito lido como dívida é
 * um erro caro. Mas ela era renderizada em toda fatura sem nada a pagar,
 * inclusive na que acabou de ser quitada e não tem estorno nenhum: ali não há
 * número para proteger, só um estado do modelo sendo ensinado.
 */
describe('InvoicesComponent · a ressalva do crédito', () => {
  let fixture: ComponentFixture<InvoicesComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(InvoicesComponent);
    http = TestBed.inject(HttpTestingController);
  });

  function abrir(data: Partial<CardInvoice>): string {
    fixture.detectChanges();
    http.match((r) => r.url === `${environment.apiUrl}/accounts`).forEach((r) => r.flush([CARTAO]));
    fixture.detectChanges();
    const today = new Date();
    const mes = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;
    http.expectOne(`${environment.apiUrl}/accounts/1/invoices`).flush([mes]);
    fixture.detectChanges();
    const call = http.expectOne((r) =>
      r.url.startsWith(`${environment.apiUrl}/accounts/1/invoices/`),
    );
    const pedido = call.request.url.split('/').pop() ?? '';
    call.flush({ ...invoice(), referenceMonth: `${pedido}-01`, ...data });
    fixture.detectChanges();
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
  }

  it('TESTE PELO NEGATIVO: fatura quitada não recebe o parágrafo do estorno', () => {
    const text = abrir({ paid: '100.00', remaining: '0.00', refunds: '0.00' });

    expect(text).toContain('Nada a pagar nesta fatura');
    // O estado descrito não é o desta fatura: não há estorno nenhum aqui.
    expect(text).not.toContain('crédito a seu favor');
    expect(text).not.toContain('abate na fatura seguinte');
  });

  it('com o total negativo, a explicação do crédito volta inteira', () => {
    const text = abrir({ refunds: '150.00', total: '-50.00', remaining: '-50.00' });

    expect(text).toContain('Nada a pagar nesta fatura');
    expect(text).toContain('crédito a seu favor');
    expect(text).toContain('abate na fatura seguinte');
  });
});
