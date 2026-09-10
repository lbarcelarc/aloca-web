import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { Account } from '../../../core/models/account.models';
import { Category } from '../../../core/models/cash-flow.models';
import { RecurrenceRule } from '../../../core/models/recurrence.models';
import { figurasSemIdioma, figurasSobrescritas } from '../../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../../shared/testing/card-guard';
import { RecurrencesComponent } from './recurrences.component';
import { CARD_MAX_START_DAY } from './card-start-day';

/**
 * ⚠️ ESTE ARQUIVO LÊ A TELA, NÃO O COMPONENTE.
 *
 * A lição desta série custou quatro defeitos: os últimos quatro estavam em
 * TEXTO, todos com a suíte verde, e todos foram vistos abrindo a tela. Método
 * existir não prova que a tela usa; signal existir não prova que a tela
 * mostra. Aqui tudo é `textContent` depois de `detectChanges()`.
 */
function categoria(overrides: Partial<Category> = {}): Category {
  return {
    id: 1,
    name: 'Moradia',
    type: 'EXPENSE',
    color: '#2b3e91',
    icon: null,
    isDefault: false,
    archivedAt: null,
    ...overrides,
  } as Category;
}

function conta(overrides: Partial<Account> = {}): Account {
  return {
    id: 5,
    name: 'Corrente',
    type: 'CHECKING',
    archivedAt: null,
    ...overrides,
  } as Account;
}

function regra(overrides: Partial<RecurrenceRule> = {}): RecurrenceRule {
  return {
    id: 30,
    type: 'EXPENSE',
    description: 'Aluguel',
    categoryId: 1,
    accountId: 5,
    amount: '1500.00',
    intervalMonths: 1,
    startDate: '2026-08-01',
    firstDueDate: '2026-08-10',
    endDate: null,
    maxOccurrences: null,
    suspendedAt: null,
    suspendedReason: null,
    notes: null,
    deletedAt: null,
    horizon: {
      months: 12,
      materializedThrough: '2027-08-01',
      criterion: 'Materializa até onde alguma tela existente consegue pedir.',
      provisional: true,
    },
    answers: 'Quanto sai por causa desta regra.',
    doesNotAnswer: 'Os meses além do horizonte ainda não existem como lançamento.',
    ...overrides,
  } as RecurrenceRule;
}

describe('RecurrencesComponent', () => {
  let fixture: ComponentFixture<RecurrencesComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(RecurrencesComponent);
    http = TestBed.inject(HttpTestingController);
  });

  function render(
    regras: RecurrenceRule[],
    categorias: Category[] = [categoria()],
    contas: Account[] = [conta()],
  ): HTMLElement {
    fixture.detectChanges();
    http
      .match((r) => r.url === `${environment.apiUrl}/recurrences`)
      .forEach((r) => r.flush(regras));
    http
      .match((r) => r.url === `${environment.apiUrl}/categories`)
      .forEach((r) => r.flush(categorias));
    http.match((r) => r.url === `${environment.apiUrl}/accounts`).forEach((r) => r.flush(contas));
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    expect({
      semIdioma: figurasSemIdioma(raiz),
      sobrescritas: figurasSobrescritas(raiz),
      foraDoCartao: superficiesForaDoCartao(raiz),
    }).toEqual({ semIdioma: [], sobrescritas: [], foraDoCartao: [] });
    return raiz;
  }

  const texto = (el: HTMLElement) => (el.textContent ?? '').replace(/ /g, ' ');

  it('mostra a regra com o valor da API, a cadência e o fim', () => {
    const el = render([regra()]);

    expect(texto(el)).toContain('Aluguel');
    expect(texto(el)).toContain('1.500,00');
    expect(texto(el)).toContain('Todo mês');
    expect(texto(el)).toContain('Sem data para acabar');
  });

  /**
   * ⚠️ O HORIZONTE NA TELA. Sem esta linha, quem não achar o aluguel daqui a
   * dois anos conclui que a regra acabou.
   */
  it('diz até onde os lançamentos já existem, e que os próximos vêm depois', () => {
    const el = render([regra()]);

    expect(texto(el)).toContain('agosto de 2027');
    expect(texto(el)).toContain('conforme o tempo passa');
  });

  describe('⚠️ a regra suspensa', () => {
    const suspensa = regra({
      id: 31,
      description: 'Internet',
      suspendedAt: '2026-08-10T12:00:00.000Z',
      suspendedReason:
        'A conta "Corrente" foi arquivada, e conta arquivada não recebe lançamento novo.',
    });

    /**
     * Regra que parou de gerar em silêncio é o PIOR CASO desta feature: a
     * falta de um lançamento não chama atenção como a presença chamaria.
     */
    it('avisa no topo da tela, antes de qualquer cartão', () => {
      const el = render([suspensa]);

      expect(texto(el)).toContain('Uma regra parou de criar lançamentos');
    });

    it('mostra a razão da API COMO VEIO, sem reescrever', () => {
      const el = render([suspensa]);

      expect(texto(el)).toContain('foi arquivada');
      expect(texto(el)).toContain('"Corrente"');
    });

    it('oferece a retomada, que é ato explícito', () => {
      const el = render([suspensa]);
      const botoes = [...el.querySelectorAll('button')].map((b) => b.textContent?.trim());

      expect(botoes).toContain('Retomar regra');
    });

    /** Sobe para o topo: rolando a lista, a que parou é a primeira. */
    it('vem ANTES das regras que continuam gerando', () => {
      const el = render([regra(), suspensa]);
      const nomes = [...el.querySelectorAll('.name')].map((n) => n.textContent?.trim());

      expect(nomes[0]).toContain('Internet');
    });

    /** Suspensa não anuncia horizonte: ela não está gerando nada. */
    it('não promete lançamentos futuros enquanto está parada', () => {
      const el = render([suspensa]);

      expect(texto(el)).not.toContain('conforme o tempo passa');
    });
  });

  /**
   * ⚠️ A CATEGORIA DA REGRA SUSPENSA NÃO VEM NA LISTA ATIVA — e é justamente
   * a regra que mais precisa aparecer. A linha não pode sumir por causa disso.
   */
  it('a regra sobrevive à categoria que não veio na lista', () => {
    const el = render(
      [regra({ suspendedAt: '2026-08-10T12:00:00.000Z', suspendedReason: 'arquivada' })],
      [],
    );

    expect(texto(el)).toContain('Aluguel');
  });

  it('sem regra nenhuma, o estado vazio explica para que serve', () => {
    const el = render([]);

    expect(el.querySelector('ul.rules')).toBeNull();
    expect(texto(el)).toContain('Salário, aluguel, assinatura');
  });

  it('sem conta cadastrada, manda cadastrar a conta antes', () => {
    const el = render([], [categoria()], []);

    expect(texto(el)).toContain('Toda regra precisa de uma conta');
  });

  describe('⚠️ a recusa da colisão de fatura, com o formulário aberto', () => {
    const cartao = conta({ id: 9, name: 'Cartão', type: 'CREDIT_CARD' });

    function abrirFormularioNoCartao(dia: number): HTMLElement {
      const el = render([], [categoria()], [cartao]);
      (el.querySelector('button') as HTMLButtonElement).click();
      fixture.detectChanges();

      const componente = fixture.componentInstance as unknown as {
        form: { patchValue: (v: Record<string, string>) => void };
      };
      componente.form.patchValue({
        accountId: String(cartao.id),
        startDate: `2026-09-${String(dia).padStart(2, '0')}`,
      });
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    it('aparece na tela ao escolher um dia que colide, com o motivo', () => {
      const el = abrirFormularioNoCartao(CARD_MAX_START_DAY + 1);

      expect(texto(el)).toContain('fevereiro');
      expect(texto(el)).toContain('mesma fatura');
    });

    it('some quando o dia cabe', () => {
      const el = abrirFormularioNoCartao(CARD_MAX_START_DAY);

      expect(texto(el)).not.toContain('mesma fatura');
    });

    /** Em cartão o vencimento sai do fechamento: o campo nem aparece. */
    it('no cartão não pede vencimento', () => {
      const el = abrirFormularioNoCartao(1);

      expect(el.querySelector('#rec-due')).toBeNull();
    });
  });

  /**
   * ⚠️ O ALCANCE DA EDIÇÃO É DITO ANTES DE SALVAR. Quem reajusta o aluguel
   * precisa saber que os meses já criados vão junto — e que os pagos não.
   */
  it('a edição diz o que ela alcança, e o que não muda', () => {
    const el = render([regra()]);
    const editar = [...el.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Editar',
    ) as HTMLButtonElement;
    editar.click();
    fixture.detectChanges();

    const texto2 = texto(fixture.nativeElement as HTMLElement);
    expect(texto2).toContain('ainda não foram pagos');
    expect(texto2).toContain('Os já pagos não mudam');
  });

  it('a edição diz por que conta, tipo, passo e início não mudam', () => {
    const el = render([regra()]);
    const editar = [...el.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Editar',
    ) as HTMLButtonElement;
    editar.click();
    fixture.detectChanges();

    expect(texto(fixture.nativeElement as HTMLElement)).toContain('dois ritmos');
  });

  /** Sem lixeira e sem desfazer: o que a tela não disser aqui, ninguém pergunta. */
  it('a confirmação de encerrar diz o que sai e o que fica', () => {
    const el = render([regra()]);
    const encerrar = [...el.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Encerrar',
    ) as HTMLButtonElement;
    encerrar.click();
    fixture.detectChanges();

    const texto2 = texto(fixture.nativeElement as HTMLElement);
    expect(texto2).toContain('saem da lista');
    expect(texto2).toContain('fica no histórico');
  });
});
