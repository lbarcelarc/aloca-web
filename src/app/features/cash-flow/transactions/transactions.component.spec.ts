import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { Transaction } from '../../../core/models/cash-flow.models';
import { environment } from '../../../../environments/environment';
import { QuickAddState } from '../../../state/quick-add.state';
import { TransactionsComponent, monthsOutsideCurrent } from './transactions.component';
import { figurasSemIdioma, figurasSobrescritas } from '../../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../../shared/testing/card-guard';

/** Molde de parcela, no formato exato que a API de produção devolve. */
function parcel(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 1,
    type: 'EXPENSE',
    status: 'PENDING',
    amount: '100.00',
    description: 'Geladeira',
    categoryId: 2,
    accountId: 3,
    destinationAccountId: null,
    operationId: null,
    categoryNameSnapshot: 'Casa',
    competenceDate: '2026-08-01',
    dueDate: '2026-08-10',
    paidAt: null,
    parentTransactionId: null,
    installmentNumber: 3,
    installmentTotal: 12,
    // Null como na API: só a primeira parcela carrega o total do plano.
    installmentPlanAmount: null,
    notes: null,
    ...overrides,
  };
}

describe('TransactionsComponent', () => {
  let fixture: ComponentFixture<TransactionsComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(TransactionsComponent);
    http = TestBed.inject(HttpTestingController);
  });

  /**
   * Responde às três cargas da abertura: a listagem do mês, as categorias e as
   * contas. A conta importa para o estado vazio — sem nenhuma ativa, a tela
   * manda cadastrar conta em vez de oferecer "novo lançamento", porque a API
   * recusa lançamento sem conta. Aqui devolvemos uma para exercitar a lista.
   */
  function render(transactions: Transaction[]): HTMLElement {
    fixture.detectChanges();
    http
      .expectOne((request) => request.url === `${environment.apiUrl}/transactions`)
      .flush(transactions);
    const categories = http.match(`${environment.apiUrl}/categories`);
    categories.forEach((request) => request.flush([]));
    const accounts = http.match((request) => request.url === `${environment.apiUrl}/accounts`);
    accounts.forEach((request) => request.flush([{ id: 3, name: 'Nubank', archivedAt: null }]));
    fixture.detectChanges();
    // A GUARDA DO POSTO, em toda renderização deste arquivo.
    expect(figurasSemIdioma(fixture.nativeElement as HTMLElement)).toEqual([]);
    expect(figurasSobrescritas(fixture.nativeElement as HTMLElement)).toEqual([]);
    expect(superficiesForaDoCartao(fixture.nativeElement as HTMLElement)).toEqual([]);
    return fixture.nativeElement as HTMLElement;
  }

  /**
   * O filtro de conta só aparece com mais de uma conta ativa — é quando ele
   * responde alguma coisa.
   */
  function renderComDuasContas(): HTMLElement {
    fixture.detectChanges();
    http.expectOne((request) => request.url === `${environment.apiUrl}/transactions`).flush([]);
    http.match(`${environment.apiUrl}/categories`).forEach((r) => r.flush([]));
    http
      .match((request) => request.url === `${environment.apiUrl}/accounts`)
      .forEach((r) =>
        r.flush([
          { id: 3, name: 'Nubank', archivedAt: null },
          { id: 4, name: 'Itaú', archivedAt: null },
        ]),
      );
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  /** O `Intl` separa "R$" do número com espaço não-quebrável. */
  function text(element: HTMLElement): string {
    return (element.textContent ?? '').replace(/\u00a0/g, ' ');
  }

  function actionsOf(element: HTMLElement): string[] {
    const cell = element.querySelector('td.actions');
    return [...(cell?.querySelectorAll('button') ?? [])].map((button) =>
      (button.textContent ?? '').trim(),
    );
  }

  /**
   * UM DESTINO, UM NOME. A navegação e a URL dizem "Lançamentos"; o `<h1>`
   * dizia "Transações". Tela de destino não pode contradizer o menu que levou
   * até ela — é a mesma regra que recusou "Carteira" no lugar de
   * "Investimentos" no rótulo da barra.
   */
  it('o título da tela é o nome do destino, não um segundo nome', () => {
    render([]);
    const h1 = (fixture.nativeElement as HTMLElement).querySelector('h1');
    expect(h1?.textContent?.trim()).toBe('Lançamentos');
  });

  it('identifica a parcela dentro da série em vez de parecer um lançamento solto', () => {
    const element = render([parcel()]);
    // O seletor mudou de `.badge.installment` para `.installment` na Fase 2:
    // o selo passou a ser a diretiva appBadge, que aplica `ui-badge`. A classe
    // `installment` é o gancho semântico e continua no elemento — o que este
    // teste verifica (o chip, seu texto e seu rótulo acessível) é o mesmo.
    const chip = element.querySelector('.installment');

    expect(chip?.textContent?.trim()).toBe('3/12');
    expect(chip?.getAttribute('aria-label')).toBe('Parcela 3 de 12 — ver série');
    // O total do plano só existe na primeira parcela; aqui não deve ser inventado.
    expect(text(element)).not.toContain('plano de');
  });

  it('mostra o total do plano na primeira parcela, que é quem o carrega', () => {
    const element = render([parcel({ installmentNumber: 1, installmentPlanAmount: '1200.00' })]);
    expect(text(element)).toContain('plano de R$ 1.200,00');
  });

  it('oferece pagar, editar, editar série, cancelar e excluir numa parcela pendente', () => {
    const element = render([parcel()]);
    expect(actionsOf(element)).toEqual(['Pagar', 'Editar', 'Editar série', 'Cancelar', 'Excluir']);
  });

  it('numa parcela paga oferece só desfazer o pagamento, que é o que a API aceita', () => {
    // A API recusa editar, cancelar e excluir uma paga, apontando o /unpay.
    // Antes a tela só informava isso; agora ela oferece o caminho — e
    // continua não oferecendo nenhuma das três que seriam recusadas.
    const element = render([parcel({ status: 'PAID', paidAt: '2026-08-10T14:30:00.000Z' })]);

    expect(actionsOf(element)).toEqual(['Desfazer pagamento']);
    expect(text(element)).toContain('em 10/08/2026');
  });

  it('renderiza transferência sem categoria e sem sinal, e oferece a edição própria', () => {
    // O RISCO DESTE BLOCO: `categoryNameSnapshot` é NULO só em transferência.
    // Interpolar direto deixaria a célula vazia, parecendo dado faltando — e o
    // sinal de despesa pintaria de vermelho um dinheiro que não foi gasto.
    const element = render([
      parcel({
        type: 'TRANSFER',
        categoryId: null,
        categoryNameSnapshot: null,
        destinationAccountId: 4,
        installmentNumber: 1,
        installmentTotal: 1,
        description: 'Reserva do mês',
      }),
    ]);

    expect(text(element)).toContain('Transferência');
    // Nem "receita" nem "despesa": não é nenhuma das duas.
    expect(text(element)).not.toContain('despesa');
    expect(text(element)).not.toContain('receita');
    // Editar EXISTE, mas leva ao formulário de transferência, não ao de
    // lançamento: aquele exige categoria, e a API responde 400 a `categoryId`
    // numa transferência. Medido em 24/08/2026: o PATCH aceita descrição,
    // valor e vencimento.
    expect(actionsOf(element)).toContain('Editar');
    expect(actionsOf(element)).toContain('Pagar');
  });

  it('marca a linha vinda de operação e não oferece caminho que a API recusa', () => {
    // Aporte: sai da conta e vai para o investimento, que NÃO é conta — o
    // lado nulo é o próprio investimento, não dado faltando.
    const element = render([
      parcel({
        type: 'TRANSFER',
        status: 'PAID',
        categoryId: null,
        categoryNameSnapshot: null,
        accountId: 3,
        destinationAccountId: null,
        operationId: 5,
        installmentNumber: 1,
        installmentTotal: 1,
        description: 'Compra de PETR4',
      }),
    ]);

    expect(text(element)).toContain('Investimento');
    // Editar, desfazer pagamento e excluir respondem 409 apontando a
    // operação. Nenhum é oferecido.
    expect(actionsOf(element)).toEqual([]);
    expect(text(element)).toContain('Alterada pela operação');
  });

  it('numa venda, o lado sem conta é o investimento e não um traço', () => {
    const element = render([
      parcel({
        type: 'TRANSFER',
        status: 'PAID',
        categoryId: null,
        categoryNameSnapshot: null,
        accountId: null,
        destinationAccountId: 3,
        operationId: 6,
        installmentNumber: 1,
        installmentTotal: 1,
        description: 'Venda de PETR4',
      }),
    ]);

    expect(text(element)).toContain('Investimento → Nubank');
  });

  it('não oferece ações numa transação cancelada', () => {
    const element = render([parcel({ status: 'CANCELED' })]);
    expect(actionsOf(element)).toEqual([]);
  });

  it('esconde "editar série" num lançamento sem parcelamento', () => {
    const element = render([parcel({ installmentTotal: 1, installmentNumber: 1 })]);

    expect(element.querySelector('.installment')).toBeNull();
    expect(actionsOf(element)).toEqual(['Pagar', 'Editar', 'Cancelar', 'Excluir']);
  });

  /**
   * UM BOTÃO PRIMÁRIO POR VEZ.
   *
   * Medido na produção em 500px: "Novo lançamento" aparecia TRÊS vezes na
   * mesma janela de 723px de altura — no cabeçalho (y 268), no estado vazio
   * (y 517) e no botão flutuante (y 595), este último por cima da borda do
   * cartão que continha o segundo.
   *
   * O do cabeçalho some abaixo de 900px por CSS (o flutuante é a forma móvel
   * dele) e o flutuante cede quando o estado vazio está na tela — é o estado
   * vazio que explica o que a ação faz, e o flutuante é um "+" sem rótulo.
   */
  describe('lançamento rápido', () => {
    function quickAdd(): QuickAddState {
      return TestBed.inject(QuickAddState);
    }

    it('lista com itens: o flutuante fica, e o do cabeçalho é o que some no mobile', () => {
      const element = render([parcel()]);

      expect(quickAdd().isSuppressed()).toBe(false);
      // O do cabeçalho continua no DOM — some por largura, não por condição,
      // porque acima de 900px não há flutuante e ele é a ação da tela.
      const header = element.querySelector('.header-actions .only-pointer');
      expect(header?.textContent?.trim()).toBe('Novo lançamento');
    });

    it('lista vazia: o flutuante cede para o estado vazio', () => {
      render([]);

      expect(quickAdd().isSuppressed()).toBe(true);
    });

    it('sem conta ativa: o flutuante também cede', () => {
      // Aqui o estado vazio manda CADASTRAR CONTA, e lançar é impossível —
      // um "+" flutuante levaria a um formulário que a API recusaria.
      fixture.detectChanges();
      http.expectOne((request) => request.url === `${environment.apiUrl}/transactions`).flush([]);
      http.match(`${environment.apiUrl}/categories`).forEach((r) => r.flush([]));
      http
        .match((request) => request.url === `${environment.apiUrl}/accounts`)
        .forEach((r) => r.flush([]));
      fixture.detectChanges();

      expect(quickAdd().isSuppressed()).toBe(true);
    });

    it('TESTE PELO NEGATIVO: sair da tela DEVOLVE o flutuante ao resto do app', () => {
      // Sem o release do destroy, abrir Lançamentos vazio uma vez apagaria o
      // botão da Início até recarregar a página.
      render([]);
      expect(quickAdd().isSuppressed()).toBe(true);

      fixture.destroy();

      expect(quickAdd().isSuppressed()).toBe(false);
    });

    it('TESTE PELO NEGATIVO: voltar a ter itens devolve o flutuante sem sair da tela', () => {
      render([]);
      expect(quickAdd().isSuppressed()).toBe(true);

      const component = fixture.componentInstance as unknown as {
        items: { set(value: Transaction[]): void };
      };
      component.items.set([parcel()]);
      fixture.detectChanges();

      expect(quickAdd().isSuppressed()).toBe(false);
    });
  });

  /**
   * DOIS REGIMES NA MESMA LISTA, sob um cabeçalho de mês só.
   *
   * Lançamento em conta aparece no mês em que acontece; compra no cartão, no
   * mês da FATURA. Medido na produção em 25/08/2026: com fechamento dia 4,
   * quatro compras feitas em agosto estavam todas na competência de setembro,
   * e "Agosto de 2026" prometia o que não entregava.
   */
  describe('regime declarado', () => {
    function renderComCartao(transactions: Transaction[]): HTMLElement {
      fixture.detectChanges();
      http
        .expectOne((request) => request.url === `${environment.apiUrl}/transactions`)
        .flush(transactions);
      http.match(`${environment.apiUrl}/categories`).forEach((r) => r.flush([]));
      http
        .match((request) => request.url === `${environment.apiUrl}/accounts`)
        .forEach((r) =>
          r.flush([
            { id: 3, name: 'Corrente', type: 'CHECKING', archivedAt: null },
            { id: 7, name: 'Nubank', type: 'CREDIT_CARD', archivedAt: null },
          ]),
        );
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    it('com cartão: a linha de regime fica na tela, permanente', () => {
      const element = renderComCartao([parcel()]);

      expect(text(element)).toContain('Compra no cartão aparece no mês da');
      expect(element.querySelector('.regime')).not.toBeNull();
    });

    it('TESTE PELO NEGATIVO: sem cartão, a linha não existe', () => {
      // Falar de fatura para quem não tem cartão é ruído permanente.
      const element = render([parcel()]);

      expect(element.querySelector('.regime')).toBeNull();
      expect(text(element)).not.toContain('Compra no cartão aparece no mês da');
    });
  });

  /**
   * ONDE A LINHA CAIU, com o `competenceDate` que a API DEVOLVEU.
   *
   * A tela RENDERIZA o mês da resposta; ela não recalcula a regra de
   * fechamento. Antes disto, salvar uma compra olhando agosto não mostrava
   * nada e a linha parecia ter sumido.
   */
  describe('onde a linha caiu', () => {
    function salvar(rows: Transaction[]): HTMLElement {
      const element = render([]);
      const component = fixture.componentInstance as unknown as {
        onSaved(rows: Transaction[]): void;
      };
      component.onSaved(rows);
      fixture.detectChanges();
      // O `reload` dispara nova listagem; responder mantém o teste limpo.
      http
        .match((request) => request.url === `${environment.apiUrl}/transactions`)
        .forEach((r) => r.flush([]));
      fixture.detectChanges();
      return element;
    }

    it('nomeia a fatura e oferece ir para lá', () => {
      const element = salvar([parcel({ competenceDate: '2026-09-01' })]);

      expect(text(element)).toContain('entrou na fatura de');
      expect(text(element)).toContain('setembro de 2026');
      expect(element.querySelector('.landed')).not.toBeNull();
    });

    it('parcelado: diz o intervalo de faturas, não só a primeira', () => {
      const element = salvar([
        parcel({ competenceDate: '2026-09-01' }),
        parcel({ id: 8, competenceDate: '2026-10-01' }),
      ]);

      expect(text(element)).toContain('setembro de 2026');
      expect(text(element)).toContain('outubro de 2026');
      expect(text(element)).toContain('as parcelas entraram nas faturas de');
    });

    it('TESTE PELO NEGATIVO: caiu no mês da tela, a frase NÃO aparece', () => {
      // Um aviso que aparece sempre deixa de ser lido — e aqui não houve
      // divergência nenhuma a explicar.
      const element = salvar([parcel({ competenceDate: '2026-08-01' })]);

      expect(element.querySelector('.landed')).toBeNull();
      expect(text(element)).not.toContain('entrou na fatura de');
    });

    it('"Ficar aqui" dispensa a frase sem sair do mês', () => {
      const element = salvar([parcel({ competenceDate: '2026-09-01' })]);
      const ficar = Array.from(element.querySelectorAll('.landed button')).find(
        (b) => (b.textContent ?? '').trim() === 'Ficar aqui',
      ) as HTMLButtonElement;

      ficar.click();
      fixture.detectChanges();

      expect(element.querySelector('.landed')).toBeNull();
    });
  });

  /**
   * Fora de um `.ui-field`, um `select` não recebia estilo nenhum e caía no
   * widget cru do navegador: medido em produção, Arial, borda
   * `rgb(133,133,133)` e 19px de altura ao lado de botões de 39px. A classe é
   * o que o liga aos tokens do app.
   */
  it('o filtro de conta usa o controle do app, não o widget cru do navegador', () => {
    const element = renderComDuasContas();
    const filtro = element.querySelector('.account-filter select');

    expect(filtro).not.toBeNull();
    expect(filtro!.classList.contains('ui-control')).toBe(true);
  });

  /**
   * O SELETOR MOSTRAVA "TODAS AS CONTAS" COM UM RECORTE ATIVO, e o defeito
   * era mudo — a mesma família do `accountId` que não era mandado.
   *
   * A causa é ordem de renderização, não conversão de tipo: o `[value]` do
   * `<select>` é aplicado na passada de atualização do elemento, e as
   * `<option>` do `@for` só existem DEPOIS. O navegador recebe
   * `select.value = "3"` quando ainda não há opção nenhuma, descarta, e o
   * controle fica no primeiro item. Nenhum erro, nenhuma falha de rede — a
   * lista e a frase abaixo dela ficavam certas, e só o controle mentia.
   *
   * Por isso a seleção passou a ser declarada na PRÓPRIA opção: ela não
   * depende de quem renderiza primeiro.
   */
  it('o seletor de conta REFLETE o recorte da URL', async () => {
    await TestBed.inject(Router).navigate([], { queryParams: { accountId: 3 } });
    const element = renderComDuasContas();
    const select = element.querySelector('.account-filter select') as HTMLSelectElement;

    expect(select.value).toBe('3');
    const marcada = [...select.options].filter((o) => o.selected).map((o) => o.textContent?.trim());
    expect(marcada).toEqual(['Nubank']);
  });

  it('sem recorte, o seletor volta para "Todas as contas"', () => {
    const element = renderComDuasContas();
    const select = element.querySelector('.account-filter select') as HTMLSelectElement;

    // `accountId()` é `null` aqui, e `null` num atributo de valor viraria a
    // string "null" — que não casa com opção nenhuma e daria o mesmo defeito
    // pelo outro lado.
    expect(select.value).toBe('');
  });

  /**
   * O PARÂMETRO QUE FALTAVA, e o defeito era MUDO.
   *
   * `TransactionFilters` declara `accountId`, a tela o passava, e
   * `TransactionsService.list` montava todos os outros parâmetros menos este.
   * A lista voltava com o mês INTEIRO enquanto a tela escrevia "Mostrando só o
   * que passou em X" por cima dela — a tela afirmando um recorte inexistente.
   * Nada estourava: por isso durou.
   */
  it('MANDA accountId para a API quando há recorte por conta', async () => {
    // A navegação é assíncrona: sem o `await`, os `queryParams` ainda não
    // chegaram ao `effect` quando a asserção roda, e o teste falha por
    // sincronismo em vez de por comportamento.
    await TestBed.inject(Router).navigate([], { queryParams: { accountId: 3 } });
    fixture.detectChanges();
    const pedidos = http.match((r) => r.url === `${environment.apiUrl}/transactions`);
    const comConta = pedidos.filter((r) => r.request.params.get('accountId') === '3');
    expect(comConta.length).toBeGreaterThan(0);
    pedidos.forEach((r) => {
      r.flush([]);
    });
    http.match(`${environment.apiUrl}/categories`).forEach((r) => {
      r.flush([]);
    });
    http
      .match((r) => r.url === `${environment.apiUrl}/accounts`)
      .forEach((r) => {
        r.flush([]);
      });
  });

  /**
   * A SIGLA, e os casos que o dado REAL trouxe.
   *
   * "13º e férias" é categoria semeada pela própria API, e a primeira versão
   * desta função a renderizava como **"ºE"**: ela limpava com `\p{L}` e
   * cortava dois caracteres, e `º` (indicador ordinal masculino) É letra em
   * Unicode. Achado na passada com dado real de 02/09/2026 — nenhum teste
   * pegava, porque nenhuma fixture tinha categoria com ordinal.
   */
  it.each([
    ['Cuidados pessoais', 'CP'],
    ['13º e férias', 'FÉ'],
    ['Impostos e taxas', 'IT'],
    ['Assinaturas', 'AS'],
    ['Educação', 'ED'],
  ])('a sigla de %s é %s', (categoria, esperado) => {
    const element = render([
      parcel({ id: 900, categoryNameSnapshot: categoria, installmentTotal: 1 }),
    ]);
    expect(element.querySelector('.sigla')?.textContent?.trim()).toBe(esperado);
  });
});

/**
 * A parte que DECIDE se a frase aparece, com teste próprio.
 *
 * Ela precisa ficar muda quando tudo caiu no mês visível: é o que separa
 * "avisar de uma divergência" de "avisar sempre".
 */
describe('monthsOutsideCurrent', () => {
  const row = (competenceDate: string) => ({ competenceDate }) as Transaction;

  it('devolve os meses distintos que não são o da tela, em ordem', () => {
    expect(
      monthsOutsideCurrent([row('2026-10-01'), row('2026-09-01'), row('2026-10-01')], '2026-08'),
    ).toEqual(['2026-09', '2026-10']);
  });

  it('TESTE PELO NEGATIVO: tudo no mês da tela devolve vazio', () => {
    expect(monthsOutsideCurrent([row('2026-08-01'), row('2026-08-01')], '2026-08')).toEqual([]);
  });

  it('aceita o mês da tela com dia junto, como vem da rota', () => {
    expect(monthsOutsideCurrent([row('2026-08-01')], '2026-08-01')).toEqual([]);
  });

  it('ignora linha sem competência em vez de inventar um mês', () => {
    expect(monthsOutsideCurrent([{} as Transaction, row('2026-09-01')], '2026-08')).toEqual([
      '2026-09',
    ]);
  });
});
