import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { AttentionBlockComponent } from './attention-block.component';
import { DashboardStore } from '../dashboard.store';

const SUMMARY = {
  totalPatrimony: '19163.46',
  compositionByClass: [],
  taxLastMonth: {
    referenceMonth: '2026-07-01',
    totalTaxDueViaDarf: '1350.00',
    totalIrWithheldAtSource: '0.00',
    darfDueDate: '2026-08-31',
  },
  generatedAt: '2026-08-19T00:18:22.106Z',
};

const BUDGET_ESTOURADO = {
  id: 1,
  categoryId: 2,
  category: { id: 2, name: 'Mercado', type: 'EXPENSE', color: null, icon: null },
  referenceMonth: '2026-08-01',
  limitAmount: '800.00',
  spent: '1200.00',
};

describe('AttentionBlockComponent', () => {
  let fixture: ComponentFixture<AttentionBlockComponent>;
  let http: HttpTestingController;
  let store: DashboardStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        DashboardStore,
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    store = TestBed.inject(DashboardStore);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AttentionBlockComponent);
  });

  function load(options: {
    summary?: Record<string, unknown>;
    budgets?: Record<string, unknown>[];
    pending?: Record<string, unknown>[];
    failSummary?: boolean;
    falharTudo?: boolean;
  }): HTMLElement {
    store.loadAll();
    const summary = http.expectOne(`${environment.apiUrl}/dashboard/summary`);
    if (options.failSummary || options.falharTudo) {
      summary.error(new ProgressEvent('error'), { status: 500, statusText: 'erro' });
    } else {
      summary.flush(options.summary ?? SUMMARY);
    }
    const budgets = http.expectOne((r) => r.url === `${environment.apiUrl}/budgets`);
    const pending = http.expectOne((r) => r.url === `${environment.apiUrl}/transactions`);
    if (options.falharTudo) {
      budgets.error(new ProgressEvent('error'), { status: 500, statusText: 'erro' });
      pending.error(new ProgressEvent('error'), { status: 500, statusText: 'erro' });
    } else {
      budgets.flush(options.budgets ?? []);
      pending.flush(options.pending ?? []);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function text(element: HTMLElement): string {
    return (element.textContent ?? '').replace(/ /g, ' ');
  }

  it('lista o DARF a pagar apontando o mês apurado e o vencimento', () => {
    const host = load({ summary: SUMMARY });
    const content = text(host);

    expect(content).toContain('DARF a pagar');
    expect(content).toContain('Julho de 2026');
    expect(content).toContain('31/08/2026');

    /*
     * ⚠️ O VALOR É AFIRMADO NO ELEMENTO, não no texto da página.
     *
     * `toContain` sobre a página inteira casaria com o valor aparecendo em
     * QUALQUER lugar — inclusive de volta dentro do texto do item, que é
     * exatamente o que esta mudança tirou de lá. É a forma de teste vazio
     * que esta base já catalogou duas vezes.
     */
    const valor = host.querySelector('.rows .row .val');
    expect(text(valor as HTMLElement)).toContain('R$ 1.350,00');
    // e ele não é dito duas vezes na mesma linha
    expect((content.match(/1\.350,00/g) ?? []).length).toBe(1);
  });

  /**
   * A LINHA INTEIRA É O LINK, e o "Ver" que ficava no fim dela saiu.
   *
   * O alvo de toque era o rótulo — 21px medidos —, e virou a linha. Sem este
   * teste, alguém devolvendo o "Ver" reintroduziria um alvo pequeno e uma
   * palavra repetida em cada item sem derrubar nada.
   */
  it('a linha inteira leva à tela que resolve, sem um "Ver" por item', () => {
    const host = load({ summary: SUMMARY });

    const linha = host.querySelector('.rows .row');
    expect(linha?.tagName).toBe('A');
    expect(linha?.getAttribute('href')).toContain('/fiscal');
    expect(text(host)).not.toContain('Ver');
  });

  /**
   * PELO NEGATIVO — orçamento e pendência NÃO ganham coluna de valor.
   *
   * O número em jogo no orçamento é o ESTOURO (`gasto − limite`), aritmética
   * de dinheiro que este front não faz; o dos pendentes é a soma dos
   * lançamentos, agregado que a API não devolve. Pôr o gasto ou somar no
   * cliente para "preencher a coluna" é o defeito que este teste existe para
   * impedir — e ele passaria despercebido, porque a tela ficaria plausível.
   */
  it('só o item que tem um valor pronto da API mostra a coluna de valor', () => {
    const host = load({
      summary: SUMMARY,
      budgets: [BUDGET_ESTOURADO],
      pending: [{ id: 3, dueDate: '2026-08-20', description: 'Mercado', amount: '1200.00' }],
    });

    const linhas = Array.from(host.querySelectorAll('.rows .row'));
    expect(linhas).toHaveLength(3);
    expect(linhas.filter((l) => l.querySelector('.val'))).toHaveLength(1);
  });

  it('lista orçamento estourado com o gasto e o limite', () => {
    const content = text(load({ summary: SUMMARY, budgets: [BUDGET_ESTOURADO] }));

    expect(content).toContain('Orçamento de Mercado estourado');
    expect(content).toContain('R$ 1.200,00');
    expect(content).toContain('R$ 800,00');
  });

  it('não fala mais em alvo de alocação', () => {
    // O alerta de concentração era calculado contra uma meta de alocação, e
    // saiu com o módulo de rebalanceamento. O bloco continua, com as outras
    // fontes — o que não pode acontecer é sobrar a frase sem o cálculo.
    const content = text(
      load({
        summary: SUMMARY,
        pending: [{ id: 3, dueDate: '2026-08-20', description: 'Mercado', amount: '1200.00' }],
      }),
    );

    expect(content).toContain('DARF a pagar');
    expect(content).toContain('1 lançamento pendente neste mês');
    expect(content).not.toContain('alvo de alocação');
  });

  it('não quebra quando a apuração do mês anterior falhou na API', () => {
    // taxLastMonth vem null: some o item de DARF, o resto do bloco fica de pé.
    const content = text(
      load({
        summary: { ...SUMMARY, taxLastMonth: null },
        budgets: [BUDGET_ESTOURADO],
      }),
    );

    expect(content).not.toContain('DARF');
    expect(content).toContain('Orçamento de Mercado estourado');
    expect(content).not.toContain('Parte das verificações não pôde ser feita agora');
  });

  it('conta os lançamentos pendentes sem somar valores', () => {
    const content = text(
      load({
        summary: SUMMARY,
        pending: [
          { id: 3, dueDate: '2026-08-20', description: 'Mercado', amount: '1200.00' },
          { id: 4, dueDate: '2026-08-10', description: 'Luz', amount: '300.00' },
        ],
      }),
    );

    expect(content).toContain('2 lançamentos pendentes neste mês');
    expect(content).toContain('10/08/2026');
    expect(content).toContain('Luz');
    // A soma dos pendentes não existe na API e não é inventada aqui.
    expect(content).not.toContain('R$ 1.500,00');
  });

  /**
   * O CARD SÓ EXISTE QUANDO TEM O QUE DIZER.
   *
   * Antes, o estado vazio gastava 88px medidos para dizer que não havia nada —
   * 20px de título, 21px de frase e 47px de moldura, num telefone de 667. E
   * era o estado em que o bloco passava a maior parte do tempo.
   */
  it('sem nada pendente: o card NÃO existe', () => {
    const raiz = load({
      summary: {
        ...SUMMARY,
        taxLastMonth: { ...SUMMARY.taxLastMonth, totalTaxDueViaDarf: '0.00' },
      },
    });

    expect(raiz.querySelector('.ui-card')).toBeNull();
    expect(text(raiz).trim()).toBe('');
  });

  it('mostra o que conseguiu e avisa quando uma fonte falhou', () => {
    const raiz = load({ failSummary: true, budgets: [BUDGET_ESTOURADO] });

    // O orçamento carregou; o resumo não. O bloco não fica em branco.
    expect(text(raiz)).toContain('Orçamento de Mercado estourado');
    expect(text(raiz)).toContain('Parte das verificações não pôde ser feita agora');
    expect(raiz.querySelector('.ui-card')).not.toBeNull();
  });

  /**
   * O CASO QUE A CONDIÇÃO ÓBVIA APAGARIA, e a razão de `partial()` entrar nela.
   *
   * Nenhuma fonte respondeu: não há item porque não houve verificação. Se a
   * condição fosse só `items().length > 0`, esta tela ficaria IDÊNTICA à de
   * quem não tem nada pendente — silêncio com cara de boa notícia, que é o
   * pior desfecho possível para um bloco que existe para avisar.
   */
  it('todas as fontes falharam: o card existe e NÃO deixa parecer que está tudo certo', () => {
    const raiz = load({ falharTudo: true });

    expect(raiz.querySelector('.ui-card')).not.toBeNull();
    expect(text(raiz)).toContain('Não foi possível conferir');
    expect(text(raiz)).not.toContain('Nada pendente');
    expect(raiz.querySelector('button')?.textContent).toContain('Tentar de novo');
  });

  it('enquanto carrega, o card não aparece — nada de card que surge e some', () => {
    store.loadAll();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.ui-card')).toBeNull();
  });
});
