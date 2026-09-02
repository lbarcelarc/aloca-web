import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { DashboardStore } from '../dashboard.store';
import { SpendingBlockComponent, sumCents } from './spending-block.component';
import { figurasSemIdioma, figurasSobrescritas } from '../../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../../shared/testing/card-guard';
import { assertIconesDecorativos } from '../../../shared/testing/icon-guard';

function totals(total: string, over: Record<string, unknown> = {}) {
  return {
    pending: '0.00',
    paid: total,
    canceled: '0.00',
    total,
    count: { pending: 0, paid: 1, canceled: 0 },
    ...over,
  };
}

function slice(name: string, total: string, over: Record<string, unknown> = {}) {
  return {
    key: `cat:${name.length}${total.length}`,
    categoryId: 10 + name.length,
    name,
    color: null,
    icon: null,
    archived: false,
    orphaned: false,
    totals: totals(total),
    ...over,
  };
}

function summary(categories: Record<string, unknown>[], over: Record<string, unknown> = {}) {
  const soma = sumCents(
    categories.map((c) => (c['totals'] as { total: string }).total),
  );
  return {
    referenceMonth: '2026-08-01',
    income: totals('0.00'),
    expense: totals(soma),
    balance: { pending: '0.00', paid: '0.00', total: '0.00' },
    transfers: totals('0.00'),
    byCategory: {
      categories,
      sum: soma,
      expenseTotal: soma,
      difference: '0.00',
      closes: true,
      answers: 'Para onde foi o gasto do mês, por categoria.',
      doesNotAnswer: 'Só DESPESA. Um estorno lançado como receita não reduz a categoria.',
      ...((over['byCategory'] as object) ?? {}),
    },
  };
}

describe('SpendingBlockComponent', () => {
  let fixture: ComponentFixture<SpendingBlockComponent>;
  let http: HttpTestingController;
  let store: DashboardStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [DashboardStore, provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(DashboardStore);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SpendingBlockComponent);
  });

  function render(body: Record<string, unknown>): HTMLElement {
    store.loadMonthSummary();
    http.expectOne((r) => r.url === `${environment.apiUrl}/transactions/summary`).flush(body);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(figurasSemIdioma(host)).toEqual([]);
    expect(figurasSobrescritas(host)).toEqual([]);
    expect(superficiesForaDoCartao(host)).toEqual([]);
    assertIconesDecorativos(host);
    return host;
  }

  const text = (host: HTMLElement) => (host.textContent ?? '').replace(/ /g, ' ');
  const segments = (host: HTMLElement) => Array.from(host.querySelectorAll('.segment'));

  it('NÃO faz chamada nova: a decomposição vem no resumo do mês', () => {
    render(summary([slice('Mercado', '100.00')]));
    // Uma segunda requisição aqui significaria ter reaberto o que a API já
    // tinha entregue de graça.
    http.verify();
  });

  it('desenha uma fatia por categoria, e as larguras somam 100%', () => {
    const host = render(
      summary([slice('Aluguel', '750.00'), slice('Mercado', '250.00')]),
    );
    const larguras = segments(host).map((el) =>
      Number((el as HTMLElement).style.width.replace('%', '')),
    );
    expect(larguras).toEqual([75, 25]);
    expect(text(host)).toContain('Aluguel');
    expect(text(host)).toContain('75%');
  });

  it('NÃO desenha a barra quando a API diz que as partes não fecham', () => {
    // Uma proporção sobre um todo que não é o todo é número mentindo com
    // aparência de exatidão — e barra empilhada parece exata por construção.
    const host = render(
      summary([slice('Mercado', '900.00')], {
        byCategory: { closes: false, difference: '100.00', expenseTotal: '1000.00' },
      }),
    );
    expect(segments(host)).toHaveLength(0);
    expect(text(host)).toContain('não fechou');
  });

  it('agrupa a cauda na legenda mas continua DESENHANDO cada segmento', () => {
    const host = render(
      summary([
        slice('A', '600.00'),
        slice('B', '100.00'),
        slice('C', '100.00'),
        slice('D', '100.00'),
        slice('E', '50.00'),
        slice('F', '30.00'),
        slice('G', '20.00'),
      ]),
    );
    // 7 categorias: 7 segmentos na barra, 6 itens na legenda (5 + "Outras 2").
    expect(segments(host)).toHaveLength(7);
    expect(host.querySelectorAll('.legend li')).toHaveLength(6);
    const conteudo = text(host);
    expect(conteudo).toContain('Outras 2');
    // O valor agrupado é a SOMA das menores, não o da maior delas.
    expect(conteudo).toContain('50,00');
  });

  it('categoria ARQUIVADA aparece, marcada — some da barra e o total deixa de fechar', () => {
    const host = render(
      summary([slice('Curso', '400.00', { archived: true }), slice('Mercado', '600.00')]),
    );
    expect(segments(host)).toHaveLength(2);
    expect(text(host)).toContain('arquivada');
  });

  it('categoria excluída usa o nome congelado e não vira link', () => {
    const host = render(
      summary([
        slice('Farmácia', '500.00', { key: 'orphan:Farmácia', categoryId: null, orphaned: true }),
        slice('Mercado', '500.00'),
      ]),
    );
    expect(text(host)).toContain('Farmácia');
    expect(text(host)).toContain('categoria excluída');
    // Sem id não há para onde linkar: um link para `categoryId=null`
    // devolveria a lista inteira dizendo que é daquela categoria.
    const links = Array.from(host.querySelectorAll('.legend a')).map((a) => a.textContent?.trim());
    expect(links).not.toContain('Farmácia');
  });

  it('fatia só com CANCELADO não vira segmento invisível na barra', () => {
    const host = render(
      summary([
        slice('Mercado', '100.00'),
        slice('Lazer', '0.00', {
          totals: { ...totals('0.00'), canceled: '999.00', count: { pending: 0, paid: 0, canceled: 1 } },
        }),
      ]),
    );
    expect(segments(host)).toHaveLength(1);
  });

  it('renderiza a ressalva que veio da API, sem reescrevê-la', () => {
    const host = render(summary([slice('Mercado', '100.00')]));
    expect(text(host)).toContain('estorno');
  });

  it('mês sem despesa não desenha barra nenhuma', () => {
    const host = render(summary([]));
    expect(segments(host)).toHaveLength(0);
    expect(text(host)).toContain('Nenhuma despesa');
  });
});

/**
 * ⚠️ ESTES TESTES NÃO AFIRMAM TER PEGADO ERRO DE FLOAT, e a ressalva é o
 * ponto. A implementação ingênua (`reduce` com `Number` e `toFixed(2)`) passa
 * em todos eles — medido, e o docblock de `sumCents` registra a busca por
 * contraexemplo que não achou nenhum nesta escala. O que eles fixam é o
 * CONTRATO da função: aritmética exata de centavos, sinal, e escala de duas
 * casas sempre presente na saída.
 *
 * Um teste chamado "sem erro de ponto flutuante" que a versão com float passa
 * seria a sexta aparição da forma de teste vazio que o CLAUDE.md da API
 * cataloga — a perigosa, a que tem nome de garantia e faz quem lê parar de
 * verificar.
 */
describe('sumCents', () => {
  it('soma em centavos exatos', () => {
    expect(sumCents(['12.34', '0.10', '0.20'])).toBe('12.64');
  });

  it('atravessa a virada de real sem perder centavo', () => {
    expect(sumCents(['0.99', '0.01'])).toBe('1.00');
    expect(sumCents(['0.05', '0.05', '0.05'])).toBe('0.15');
  });

  it('lida com valor negativo', () => {
    expect(sumCents(['10.00', '-2.50'])).toBe('7.50');
  });

  it('a saída SEMPRE tem duas casas, inclusive no zero e no valor redondo', () => {
    // É o que permite o resultado voltar para `sumCents` ou para o `money`
    // sem tratamento: escala de saída igual à de entrada.
    expect(sumCents([])).toBe('0.00');
    expect(sumCents(['0.00'])).toBe('0.00');
    expect(sumCents(['1.50', '1.50'])).toBe('3.00');
  });

  it('a saída volta a ser entrada válida — somar em duas etapas dá o mesmo', () => {
    const todos = ['10.01', '20.02', '30.03', '40.04'];
    const emDuas = sumCents([sumCents(todos.slice(0, 2)), sumCents(todos.slice(2))]);
    expect(emDuas).toBe(sumCents(todos));
    expect(emDuas).toBe('100.10');
  });
});
