import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { AccountsService } from '../../../core/services/accounts.service';
import { AccountsComponent } from './accounts.component';
import { figurasSemIdioma, figurasSobrescritas } from '../../../shared/testing/figure-guard';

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

  it('a dica do valor inicial ACOMPANHA a escolha do tipo', () => {
    // O rótulo já dizia "Dívida inicial" no cartão enquanto a dica embaixo
    // dele falava de cheque especial — que não existe em cartão, e cujo
    // negativo ali significaria o contrário (crédito a favor).
    abrirFormulario();
    const dica = () =>
      (query('#account-balance')?.parentElement?.textContent ?? '').replace(/\s+/g, ' ');

    expect(dica()).toContain('cheque especial');

    escolherTipo('CREDIT_CARD');

    expect(dica()).toContain('Quanto você já devia neste cartão');
    expect(dica()).not.toContain('cheque especial');
  });

  it('voltar para conta de caixa esconde o ciclo de novo', () => {
    abrirFormulario();
    escolherTipo('CREDIT_CARD');
    expect(query('#account-closing')).not.toBeNull();

    escolherTipo('CHECKING');

    expect(query('#account-closing')).toBeNull();
  });

  function preencherCiclo(fechamento: number, vencimento: number): void {
    const f = query('#account-closing') as HTMLInputElement;
    f.value = String(fechamento);
    f.dispatchEvent(new Event('input'));
    const v = query('#account-due') as HTMLInputElement;
    v.value = String(vencimento);
    v.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function salvar(): void {
    (
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(
        (b) => (b.textContent ?? '').trim() === 'Salvar',
      ) as HTMLButtonElement
    ).click();
  }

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
    request.flush({ id: 1 });
  });

  /**
   * ⚠️ O CAMPO DIZ "DÍVIDA" E A API GUARDA "SALDO" — o sinal tem que virar
   * na fronteira, e não virava.
   *
   * O rótulo do formulário em cartão é **Dívida inicial**, com a dica
   * "Quanto você já devia neste cartão". A API guarda `initialBalance`, que é
   * um SALDO: em cartão, dever R$ 2.000 é saldo −2.000. O formulário mandava
   * `+2000`, que a API lê como CRÉDITO A FAVOR de dois mil.
   *
   * Medido contra a API real em 02/09/2026: cartão com "dívida inicial" 2.000
   * e uma compra de 500 devolvia `creditCardDebt: -1500,00` — dívida
   * NEGATIVA, quando a verdade é que se deve 2.500. O sinal errado esconde
   * dívida, e com a barra de limite em cima disso o cartão apareceria com
   * folga que não tem.
   */
  it('cartão: a DÍVIDA inicial vira saldo NEGATIVO na API', () => {
    abrirFormulario();
    escolherTipo('CREDIT_CARD');
    preencher('Cartão Itaú', '2.000,00');
    preencherCiclo(25, 5);
    salvar();

    const request = http.expectOne(`${environment.apiUrl}/accounts`);
    expect((request.request.body as Record<string, unknown>)['initialBalance']).toBe(
      '-2000.00',
    );
    request.flush({ id: 1 });
  });

  it('cartão sem dívida inicial manda zero, não "-0"', () => {
    abrirFormulario();
    escolherTipo('CREDIT_CARD');
    preencher('Cartão Itaú', '0,00');
    preencherCiclo(25, 5);
    salvar();

    const request = http.expectOne(`${environment.apiUrl}/accounts`);
    expect((request.request.body as Record<string, unknown>)['initialBalance']).toBe('0.00');
    request.flush({ id: 1 });
  });

  it('TESTE PELO NEGATIVO: conta de caixa NÃO tem o sinal invertido', () => {
    // Em conta corrente o campo é SALDO e negativo é cheque especial: virar
    // o sinal aqui transformaria todo saldo positivo em dívida.
    abrirFormulario();
    preencher('Corrente', '100,00');
    salvar();

    const request = http.expectOne(`${environment.apiUrl}/accounts`);
    expect((request.request.body as Record<string, unknown>)['initialBalance']).toBe('100.00');
    request.flush({ id: 2 });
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
    request.flush({ id: 2 });
  });

  /**
   * A LINHA QUE FALTAVA NA TABELA DE CARTÕES.
   *
   * A tabela de caixa já dizia quanto ficou de fora do saldo por ser anterior
   * ao `initialDate`. A de cartões não tinha essa linha — o campo vinha no
   * payload e o template o descartava. Na produção isso deixou a dívida em
   * R$ 0,00 ao lado de uma fatura de R$ 455,00 sem nada na tela explicando a
   * diferença, e com o texto ainda afirmando que a dívida era a maior das duas.
   *
   * Só um teste que lê o `textContent` pega isso: os dados existiam no
   * componente o tempo todo.
   */
  /**
   * O campo é pt-BR e a API manda escala fixa com PONTO. Sem conversão na
   * abertura, editar uma conta de R$ 1.234,56 mostrava `1234.56` numa tela em
   * que todo o resto é `R$ 1.234,56` — e o ponto só virava vírgula depois da
   * primeira tecla, o que faz a pessoa duvidar se aquilo é decimal ou milhar
   * justamente no único valor de caixa que o sistema não recalcula.
   */
  describe('saldo inicial ao abrir a edição', () => {
    const CONTA = {
      id: 3,
      name: 'Conta corrente',
      type: 'CHECKING',
      closingDay: null,
      dueDay: null,
      initialBalance: '1234.56',
      initialDate: '2026-08-01',
      paidIncome: '0.00',
      paidExpense: '0.00',
      transfersIn: '0.00',
      transfersOut: '0.00',
      currentBalance: '1234.56',
      disregardedBeforeInitialDate: { count: 0, net: '0.00' },
      archivedAt: null,
    };

    function abrirEdicao(): HTMLInputElement {
      TestBed.inject(AccountsService).list().subscribe();
      http
        .match((r) => r.url === `${environment.apiUrl}/accounts`)
        .forEach((r) => r.flush([CONTA]));
      fixture.detectChanges();
      const element = fixture.nativeElement as HTMLElement;
      [...element.querySelectorAll('button')]
        .find((b) => (b.textContent ?? '').trim() === 'Editar')!
        .click();
      fixture.detectChanges();
      return element.querySelector<HTMLInputElement>('#account-balance')!;
    }

    it('abre no formato da tela, não no da API', () => {
      const campo = abrirEdicao();

      expect(campo.value).toBe('1.234,56');
      // Pelo negativo: o formato cru da API não pode aparecer no campo.
      expect(campo.value).not.toBe('1234.56');
      expect(campo.value).not.toContain('.56');
    });

    /**
     * A IDA E A VOLTA SÃO O MESMO NÚMERO — é a garantia que separa "inverter
     * o sinal" de "corromper o valor". Sem a volta, editar um cartão e salvar
     * sem tocar no campo trocaria o sinal a cada gravação.
     */
    it('cartão: a dívida guardada como saldo negativo volta POSITIVA ao campo', () => {
      const CARTAO_COM_DIVIDA = {
        ...CONTA,
        id: 9,
        name: 'Cartão',
        type: 'CREDIT_CARD',
        closingDay: 25,
        dueDay: 5,
        initialBalance: '-2000.00',
        currentBalance: '-2000.00',
      };
      TestBed.inject(AccountsService).list().subscribe();
      http
        .match((r) => r.url === `${environment.apiUrl}/accounts`)
        .forEach((r) => r.flush([CARTAO_COM_DIVIDA]));
      fixture.detectChanges();
      const element = fixture.nativeElement as HTMLElement;
      [...element.querySelectorAll('button')]
        .find((b) => (b.textContent ?? '').trim() === 'Editar')!
        .click();
      fixture.detectChanges();

      const campo = element.querySelector<HTMLInputElement>('#account-balance')!;
      // `toDisplayDecimal` corta zeros à direita: "2000.00" vira "2.000".
      // O que importa é o SINAL, e o menos não pode aparecer no campo.
      expect(campo.value).toBe('2.000');
      expect(campo.value).not.toContain('-');

      // E salvar sem tocar no campo devolve o MESMO saldo negativo.
      salvar();
      const request = http.expectOne(`${environment.apiUrl}/accounts/9`);
      // "-2000", e não "-2000.00": a máscara corta zeros à direita e a API
      // aceita as duas grafias. O que a asserção guarda é a GRANDEZA e o
      // SINAL — antes da correção isto voltava "2.000", que a API leria
      // como dois reais de crédito a favor.
      const enviado = (request.request.body as Record<string, unknown>)[
        'initialBalance'
      ] as string;
      expect(Number(enviado)).toBe(-2000);
      request.flush({ id: 9 });
    });
  });

  describe('cartão: o que a dívida não contou', () => {
    const CARTAO = {
      id: 4,
      name: 'Cartão de crédito Nubank',
      type: 'CREDIT_CARD',
      closingDay: 4,
      dueDay: 11,
      initialBalance: '0.00',
      initialDate: '2026-08-24',
      paidIncome: '0.00',
      paidExpense: '0.00',
      transfersIn: '0.00',
      transfersOut: '0.00',
      currentBalance: '0.00',
      disregardedBeforeInitialDate: { count: 4, net: '-535.00' },
      archivedAt: null,
    };

    function render(card: Record<string, unknown>): string {
      // O `beforeEach` já respondeu a lista vazia; aqui ela é recarregada com
      // o cartão, pelo mesmo signal que a tela lê.
      TestBed.inject(AccountsService).list().subscribe();
      http.match((r) => r.url === `${environment.apiUrl}/accounts`).forEach((r) => r.flush([card]));
      fixture.detectChanges();
      return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
    }

    it('mostra contagem, data e valor do que ficou de fora', () => {
      const text = render(CARTAO);

      expect(text).toContain('4 compras são anteriores a');
      // TESTE PELO NEGATIVO: o status interno não volta para a tela. O leitor
      // vê "Falta pagar" na tela de faturas; "compra paga" diz o contrário.
      expect(text).not.toContain('paga(s)');
      expect(text).not.toContain('compra(s)');
      expect(text).toContain('24/08/2026');
      expect(text).toContain('R$ 535,00');
      expect(text).toContain('pode ficar menor que a fatura');
    });

    it('TESTE PELO NEGATIVO: sem desconsiderado, a linha não aparece', () => {
      const text = render({
        ...CARTAO,
        paidExpense: '535.00',
        currentBalance: '-535.00',
        disregardedBeforeInitialDate: { count: 0, net: '0.00' },
      });

      expect(text).not.toContain('ficam de fora desta dívida');
      expect(text).not.toContain('compra(s) paga(s) são anteriores a');
    });

    it('TESTE PELO NEGATIVO: a dívida NÃO sai negativa', () => {
      // O `currentBalance` do cartão vem negativo porque é dívida. Impresso
      // cru sob o cabeçalho "Dívida" ele lê como crédito — e a Início e
      // Faturas mostram o mesmo número positivo.
      const text = render({
        ...CARTAO,
        paidExpense: '535.00',
        currentBalance: '-535.00',
        disregardedBeforeInitialDate: { count: 0, net: '0.00' },
      });

      expect(text).toContain('R$ 535,00');
      expect(text).not.toContain('-R$ 535,00');
      expect(text).not.toContain('aparece negativo');
    });

    it('a data do saldo inicial sai em pt-BR, não em ISO', () => {
      const text = render(CARTAO);

      expect(text).not.toContain('2026-08-24');
    });
  });

  /**
   * O DESFECHO QUE NÃO VOLTA precisa parecer diferente dos que voltam.
   *
   * Medido na produção em 25/08/2026, tema escuro: "Editar", "Arquivar" e
   * "Excluir" saíam os três em rgb(138,176,255), a 16px um do outro. A altura
   * de 44px estava certa (isso eu tinha errado no diagnóstico); o que faltava
   * era distinguir o único que apaga. A classe já existia e já era usada em
   * Lançamentos, Renda fixa e Importação.
   */
  describe('excluir conta', () => {
    function renderConta(): HTMLElement {
      TestBed.inject(AccountsService).list().subscribe();
      http
        .match((r) => r.url === `${environment.apiUrl}/accounts`)
        .forEach((r) =>
          r.flush([
            {
              id: 1,
              name: 'Conta corrente Nubank',
              type: 'CHECKING',
              closingDay: null,
              dueDay: null,
              initialBalance: '0.00',
              initialDate: '2026-08-24',
              paidIncome: '0.00',
              paidExpense: '0.00',
              transfersIn: '0.00',
              transfersOut: '0.00',
              currentBalance: '0.00',
              disregardedBeforeInitialDate: { count: 0, net: '0.00' },
              archivedAt: null,
            },
          ]),
        );
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    function botao(root: HTMLElement, texto: string): HTMLElement {
      return Array.from(root.querySelectorAll('td.actions *')).find(
        (el) => (el.textContent ?? '').trim() === texto,
      ) as HTMLElement;
    }

    it('Excluir carrega a classe destrutiva do projeto', () => {
      const root = renderConta();

      expect(botao(root, 'Excluir').classList).toContain('is-danger-text');
    });

    it('TESTE PELO NEGATIVO: Arquivar e Editar NÃO a carregam', () => {
      // Se a classe caísse em todos, ela deixaria de distinguir — que é o
      // problema que ela existe para resolver.
      const root = renderConta();

      expect(botao(root, 'Arquivar').classList).not.toContain('is-danger-text');
      expect(botao(root, 'Editar').classList).not.toContain('is-danger-text');
      expect(botao(root, 'Ver lançamentos').classList).not.toContain('is-danger-text');
    });

    it('Excluir é afastado do vizinho que mais se parece com ele', () => {
      const root = renderConta();

      expect(botao(root, 'Excluir').classList).toContain('destructive');
      expect(botao(root, 'Arquivar').classList).not.toContain('destructive');
    });

    it('TESTE PELO NEGATIVO: cartão não oferece Excluir', () => {
      // Cartão com lançamento não se exclui — a tela nem oferece o caminho.
      TestBed.inject(AccountsService).list().subscribe();
      http
        .match((r) => r.url === `${environment.apiUrl}/accounts`)
        .forEach((r) =>
          r.flush([
            {
              id: 4,
              name: 'Nubank',
              type: 'CREDIT_CARD',
              closingDay: 4,
              dueDay: 11,
              initialBalance: '0.00',
              initialDate: '2026-08-24',
              paidIncome: '0.00',
              paidExpense: '0.00',
              transfersIn: '0.00',
              transfersOut: '0.00',
              currentBalance: '0.00',
              disregardedBeforeInitialDate: { count: 0, net: '0.00' },
              archivedAt: null,
            },
          ]),
        );
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;

      expect(botao(root, 'Excluir')).toBeUndefined();
      expect(botao(root, 'Arquivar')).toBeDefined();
    });
  });

  /**
   * A LINHA DA CONTA, COM A GUARDA DO POSTO.
   *
   * O `beforeEach` deste arquivo devolve `[]` — lista vazia —, então nenhuma
   * linha de conta era renderizada e a decomposição do saldo ("R$ 8.000,00 de
   * saldo inicial em … · entradas …") nunca passava por asserção nenhuma. Foi
   * a varredura da PRODUÇÃO que a achou fora da face, não este arquivo.
   */
  it('a decomposição do saldo é dinheiro, e passa pela guarda do posto', () => {
    const outro = TestBed.createComponent(AccountsComponent);
    outro.detectChanges();
    http
      .match((r) => r.url === `${environment.apiUrl}/accounts`)
      .forEach((r) =>
        r.flush([
          {
            id: 1,
            name: 'Conta Corrente',
            type: 'CHECKING',
            initialBalance: '8000.00',
            initialDate: '2026-06-01',
            paidIncome: '8650.00',
            paidExpense: '3460.27',
            transfersIn: '0.00',
            transfersOut: '2450.80',
            currentBalance: '10739.93',
            disregardedBeforeInitialDate: { count: 0, net: '0.00' },
            archivedAt: null,
          },
        ]),
      );
    outro.detectChanges();

    const raiz = outro.nativeElement as HTMLElement;
    expect(raiz.textContent).toContain('de saldo inicial em');
    expect(figurasSemIdioma(raiz)).toEqual([]);
    expect(figurasSobrescritas(raiz)).toEqual([]);
  });
});
