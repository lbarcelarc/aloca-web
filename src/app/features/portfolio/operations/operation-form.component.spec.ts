import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { OperationFormComponent } from './operation-form.component';
import { OPERATION_FIELDS } from './operation-fields';
import type { OperationType } from '../../../core/models/portfolio.models';

/**
 * A PONTE COM O CAIXA, E O DEFEITO DE FORMA QUE A APAGAVA.
 *
 * `syncFields()` remove todo controle que não seja base nem campo do tipo
 * escolhido. A lista de base era uma constante literal escrita à mão ao lado
 * do laço, e `cashAccountId` não estava nela: o campo renderizava, aceitava a
 * escolha, e o controle era removido no CONSTRUTOR — antes de qualquer
 * interação. Medido na produção: o `<select>` ficava sem as classes `ng-*`
 * (sinal de que `formControlName` não achou controle), `getRawValue()` não
 * trazia a chave, e toda operação registrada pela tela nascia sem ponte com o
 * caixa. Sem erro, sem 400, sem nada na tela.
 */
describe('OperationFormComponent — ponte com o caixa', () => {
  let fixture: ComponentFixture<OperationFormComponent>;
  let http: HttpTestingController;
  let element: HTMLElement;

  const ATIVOS = [{ id: 7, ticker: 'PETR4', name: 'Petrobras PN', class: 'ACAO', currency: 'BRL' }];
  const CORRETORAS = [{ id: 9, name: 'Nubank' }];
  const CONTAS = [{ id: 4, name: 'Conta corrente', type: 'CHECKING', archivedAt: null }];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(OperationFormComponent);
    http = TestBed.inject(HttpTestingController);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();

    http.match((r) => r.url === `${environment.apiUrl}/assets`).forEach((r) => r.flush(ATIVOS));
    http
      .match((r) => r.url === `${environment.apiUrl}/custodians`)
      .forEach((r) => r.flush(CORRETORAS));
    http.match((r) => r.url === `${environment.apiUrl}/accounts`).forEach((r) => r.flush(CONTAS));
    fixture.detectChanges();
  });

  function escolher(id: string, indice: number): void {
    const select = element.querySelector<HTMLSelectElement>(`#${id}`)!;
    select.selectedIndex = indice;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
  }

  function digitar(id: string, valor: string): void {
    const campo = element.querySelector<HTMLInputElement>(`#${id}`)!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }

  function preencherCompra(comConta: boolean): void {
    escolher('assetId', 1);
    escolher('custodianId', 1);
    if (comConta) escolher('cashAccountId', 1);
    digitar('quantity', '10');
    digitar('unitPrice', '30,00');
    element.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true }));
    fixture.detectChanges();
  }

  function corpoEnviado(): Record<string, unknown> {
    const pedido = http.expectOne(`${environment.apiUrl}/operations`);
    return pedido.request.body as Record<string, unknown>;
  }

  /**
   * O controle precisa ESTAR LIGADO. É o que faltava: sem controle, o
   * `<select>` fica sem as classes que o Angular aplica, e nada denuncia.
   */
  it('o seletor de conta está ligado a um controle de verdade', () => {
    const select = element.querySelector<HTMLSelectElement>('#cashAccountId')!;

    expect(select.className).toContain('ng-');
    expect(element.querySelector('#cashAccountId.ng-untouched')).not.toBeNull();
  });

  it('escolher a conta manda cashAccountId no corpo, como inteiro', () => {
    preencherCompra(true);
    const corpo = corpoEnviado();

    expect(corpo['cashAccountId']).toBe(4);
    // Inteiro, não o texto que o `<select>` devolve — a API tipa como int.
    expect(typeof corpo['cashAccountId']).toBe('number');
  });

  /**
   * Pelo negativo, e é o que mantém a ponte OPCIONAL: sem escolher conta, a
   * chave não pode aparecer. Mandar `null` aqui não é o mesmo que omitir —
   * quem usa só a carteira segue registrando operação sem conta nenhuma.
   */
  it('sem escolher conta, cashAccountId não vai no corpo', () => {
    preencherCompra(false);
    const corpo = corpoEnviado();

    expect('cashAccountId' in corpo).toBe(false);
  });

  /**
   * O DEFEITO ERA DE FORMA: duas fontes de verdade para "quais controles a
   * operação tem" — o grupo e a lista literal ao lado do laço. Este teste
   * cobre a CLASSE: nenhum controle declarado no grupo pode ser removido por
   * `syncFields`, em nenhum tipo. Um controle novo adicionado ao grupo já
   * nasce coberto.
   */
  it('nenhum controle base é removido, em nenhum tipo de operação', () => {
    const componente = fixture.componentInstance as unknown as {
      form: { controls: Record<string, unknown> };
      syncFields(): void;
    };
    // A base é o que existe hoje MENOS os campos do tipo corrente — o
    // construtor já rodou `syncFields()` para compra, então os campos de
    // negociação estão no grupo e não são base.
    const camposDaCompra = new Set(OPERATION_FIELDS['BUY'].map((f) => f.name as string));
    const base = Object.keys(componente.form.controls).filter((n) => !camposDaCompra.has(n));
    expect(base).toContain('cashAccountId');

    const tipos = Object.keys(OPERATION_FIELDS) as OperationType[];
    for (const tipo of tipos) {
      escolher('type', tipos.indexOf(tipo));
      const agora = Object.keys(componente.form.controls);
      for (const nome of base) {
        expect(agora, `${nome} sumiu no tipo ${tipo}`).toContain(nome);
      }
    }
  });

  /** Em tipo que não move caixa o campo some da TELA — mas o controle fica. */
  it('em desdobramento o campo sai da tela, e o controle continua existindo', () => {
    const tipos = Object.keys(OPERATION_FIELDS) as OperationType[];
    escolher('type', tipos.indexOf('SPLIT'));

    expect(element.querySelector('#cashAccountId')).toBeNull();
    const componente = fixture.componentInstance as unknown as {
      form: { controls: Record<string, unknown> };
    };
    expect(Object.keys(componente.form.controls)).toContain('cashAccountId');
  });

  /**
   * ⚠️ O RÓTULO DA DATA — O ITEM MAIS FÁCIL DE ESQUECER DESTA FEATURE, E O
   * ÚNICO QUE NÃO QUEBRA NADA AO SER ESQUECIDO.
   *
   * Em provento, `operationDate` é a DATA-EX. A forma do campo é idêntica à
   * de uma compra: mesma string de data, mesmo `<input type="date">`, mesmo
   * validador. Um formulário que continue dizendo "Data em que aconteceu"
   * colhe a data de PAGAMENTO no campo da data-ex — e o efeito não é um campo
   * errado numa lista: é o rendimento do mês saindo MAIOR do que foi, três
   * telas adiante, sem nada falhar.
   *
   * Por isso o teste é sobre o TEXTO RENDERIZADO, e não sobre a tabela: a
   * tabela pode estar certa e o template ignorá-la.
   */
  it('em dividendo a data se chama DATA-EX, e não "data em que aconteceu"', () => {
    const tipos = Object.keys(OPERATION_FIELDS) as OperationType[];
    escolher('type', tipos.indexOf('DIVIDEND'));

    const rotulo = element.querySelector<HTMLLabelElement>('label[for="operationDate"]');
    expect(rotulo?.textContent?.trim()).toBe('Data-ex');

    const texto = (element.textContent ?? '').replace(/\s+/g, ' ');
    expect(texto).not.toContain('Data em que aconteceu');
    // E a tela diz o que a data-ex É, porque o nome sozinho não basta para
    // quem nunca ouviu o termo.
    expect(texto).toContain('SEM direito ao provento');
    expect(texto).toContain('Não é o dia em que o dinheiro caiu na conta');
  });

  it('em compra a data continua sendo a do negócio', () => {
    const rotulo = element.querySelector<HTMLLabelElement>('label[for="operationDate"]');
    expect(rotulo?.textContent?.trim()).toBe('Data em que aconteceu');
    expect(element.querySelector('#paymentDate')).toBeNull();
  });

  it('em JCP a data-ex vale igual: o rótulo é do tipo, não do dividendo', () => {
    const tipos = Object.keys(OPERATION_FIELDS) as OperationType[];
    escolher('type', tipos.indexOf('JCP'));
    expect(
      element.querySelector<HTMLLabelElement>('label[for="operationDate"]')?.textContent?.trim(),
    ).toBe('Data-ex');
  });

  it('provento tem DUAS datas, e a de pagamento é opcional', () => {
    const tipos = Object.keys(OPERATION_FIELDS) as OperationType[];
    escolher('type', tipos.indexOf('DIVIDEND'));

    expect(element.querySelector('#paymentDate')).not.toBeNull();
    const rotulo = element.querySelector<HTMLLabelElement>('label[for="paymentDate"]');
    expect(rotulo?.textContent).toContain('Data do pagamento');
    expect(rotulo?.textContent).toContain('opcional');
    // A tela diz que as duas podem cair em meses diferentes — sem isso, a
    // divergência entre "rendeu em julho" e "entrou em agosto" pareceria bug.
    const texto = (element.textContent ?? '').replace(/\s+/g, ' ');
    expect(texto).toContain('podem cair em meses diferentes');
  });

  it('provento OFERECE conta do dinheiro, e diz que entra como receita', () => {
    const tipos = Object.keys(OPERATION_FIELDS) as OperationType[];
    escolher('type', tipos.indexOf('DIVIDEND'));

    expect(element.querySelector('#cashAccountId')).not.toBeNull();
    const texto = (element.textContent ?? '').replace(/\s+/g, ' ');
    expect(texto).toContain('credita essa conta');
    expect(texto).toContain('receita do mês');
    // TESTE PELO NEGATIVO: "aportar não é gastar" é sobre COMPRA. Num
    // provento a frase seria uma garantia certa no lugar errado — e ainda por
    // cima falsa, porque provento É receita.
    expect(texto).not.toContain('Aportar não é gastar');
  });

  it('trocar de provento para desdobramento limpa a data de pagamento', () => {
    const tipos = Object.keys(OPERATION_FIELDS) as OperationType[];
    escolher('type', tipos.indexOf('DIVIDEND'));
    digitar('paymentDate', '2026-08-14');

    escolher('type', tipos.indexOf('SPLIT'));

    const componente = fixture.componentInstance as unknown as {
      form: { getRawValue(): Record<string, string> };
    };
    // Mandá-la num tipo que não a aceita é 400 num campo que a tela escondeu.
    expect(componente.form.getRawValue()['paymentDate']).toBe('');
  });
  /**
   * "APORTAR NÃO É GASTAR" É VERDADE NA COMPRA E FALSA NA VENDA.
   *
   * A frase existe para impedir um mal-entendido caro: sem ela o aporte
   * pareceria despesa e o gasto do mês ficaria inutilizável. Mas ela era
   * exibida também na VENDA, que credita a conta e não tem aporte nenhum —
   * uma garantia certa, no lugar errado, contradizendo a primeira linha da
   * própria dica ("a operação credita essa conta").
   */
  it('TESTE PELO NEGATIVO: na venda o campo não fala de aporte', () => {
    const tipos = Object.keys(OPERATION_FIELDS) as OperationType[];
    escolher('type', tipos.indexOf('SELL'));
    fixture.detectChanges();

    const texto = (element.textContent ?? '').replace(/\s+/g, ' ');
    expect(texto).toContain('credita essa conta');
    expect(texto).not.toContain('Aportar não é gastar');
    // A garantia que vale nos dois sentidos continua: desembolso com taxas
    // difere da base de custo.
    expect(texto).toContain('desembolso real');
  });

  it('na compra a frase do aporte continua inteira', () => {
    const tipos = Object.keys(OPERATION_FIELDS) as OperationType[];
    escolher('type', tipos.indexOf('BUY'));
    fixture.detectChanges();

    const texto = (element.textContent ?? '').replace(/\s+/g, ' ');
    expect(texto).toContain('debita essa conta');
    expect(texto).toContain('Aportar não é gastar');
  });
});
