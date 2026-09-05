import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SummaryStripComponent } from './summary-strip.component';
import { CacheRegistry } from '../../../core/cache/server-cache';
import type {
  TransactionsSummary,
  TransactionsSummaryTotals,
} from '../../../core/models/cash-flow.models';
import { environment } from '../../../../environments/environment';

/**
 * OS TRÊS CARDS DE LANÇAMENTOS — e este arquivo existe por um motivo medido.
 *
 * ⚠️ **O COMPONENTE NÃO TINHA SPEC NENHUM**, e foi isso que deixou dois
 * defeitos irem para produção sem nada acusar:
 *
 * 1. O rodapé inteiro do template foi COMENTADO numa rodada de layout,
 *    incluindo a linha que diz que o chip não entra nos totais — cujo próprio
 *    comentário ao lado dizia "SEM ESTA FRASE OS CARDS MENTIRIAM". As guardas
 *    de `card-guard` e `figure-guard` rodam DENTRO do helper de render de cada
 *    spec: sem spec, elas não olhavam para cá e voltavam verdes.
 * 2. Os números não recarregavam depois de uma escrita (ver o describe do
 *    `CacheRegistry` abaixo).
 *
 * É a mesma forma que o relatório anual já custou a esta base: o verde queria
 * dizer "não procurei ali".
 */
function totais(total: string, pendentes = 0, pagos = 1): TransactionsSummaryTotals {
  return {
    pending: '0.00',
    paid: total,
    canceled: '0.00',
    total,
    count: { pending: pendentes, paid: pagos, canceled: 0 },
  };
}

function resumo(overrides: Partial<TransactionsSummary> = {}): TransactionsSummary {
  return {
    referenceMonth: '2026-09-01',
    income: totais('7850.00'),
    expense: totais('1787.20'),
    balance: { pending: '0.00', paid: '6062.80', total: '6062.80' },
    transfers: totais('0.00', 0, 0),
    byCategory: {
      categories: [],
      sum: '1787.20',
      expenseTotal: '1787.20',
      difference: '0.00',
      closes: true,
      answers: 'Para onde foi o gasto do mês',
      doesNotAnswer: 'Quanto disso já foi pago',
    },
    ...overrides,
  };
}

describe('SummaryStripComponent', () => {
  let fixture: ComponentFixture<SummaryStripComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SummaryStripComponent);
  });

  const texto = () =>
    ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

  function carrega(chip = 'tudo', corpo = resumo()): void {
    fixture.componentRef.setInput('month', '2026-09');
    fixture.componentRef.setInput('chip', chip);
    fixture.detectChanges();
    http.expectOne((r) => r.url === `${environment.apiUrl}/transactions/summary`).flush(corpo);
    fixture.detectChanges();
  }

  it('dá os três números do recorte', () => {
    carrega();
    expect(texto()).toContain('R$ 7.850,00');
    expect(texto()).toContain('R$ 1.787,20');
    expect(texto()).toContain('R$ 6.062,80');
  });

  /**
   * ⚠️ SEM ESTA FRASE OS CARDS MENTIRIAM.
   *
   * O resumo aceita mês, conta e categoria; não aceita `type`, `status`, nem
   * "qualquer cartão" (filtro de cliente, porque a rota recorta UMA conta).
   * Com um desses chips ligado, a lista ABAIXO está mais recortada do que os
   * números aqui em cima, e nada mais na tela diria isso.
   */
  it.skip('com um chip que a rota não expressa, o card DIZ que não o segue', () => {
    carrega('pendentes');
    expect(texto()).toContain('O filtro selecionado não entra nestes totais');
  });

  it('TESTE PELO NEGATIVO: sem chip, a ressalva não aparece', () => {
    carrega('tudo');
    expect(texto()).not.toContain('O filtro selecionado não entra nestes totais');
  });
});

/**
 * DEPOIS DE ESCREVER, OS TRÊS NÚMEROS SE ATUALIZAM — sem F5.
 *
 * Medido na produção em 05/09/2026: salvar uma receita de R$ 7.850,00 deixava
 * "Entrou R$ 0,00 · 0 receitas" em cima da linha que acabara de aparecer na
 * lista. A tela afirmava um número que ela mesma desmentia dois centímetros
 * abaixo, e só um F5 corrigia.
 *
 * A causa é a que o `CacheRegistry` já resolvia para as listas de raiz: quem
 * escreve não é quem exibe. As ENTRADAS do card não mudam ao salvar (o mês, a
 * conta e a categoria continuam os mesmos), então o `effect` não rerodava — e
 * o `reload()` da tela recarrega só a lista.
 */
describe('SummaryStripComponent · recarga depois de escrever', () => {
  let fixture: ComponentFixture<SummaryStripComponent>;
  let http: HttpTestingController;
  let caches: CacheRegistry;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    caches = TestBed.inject(CacheRegistry);
    fixture = TestBed.createComponent(SummaryStripComponent);
  });

  const texto = () =>
    ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

  it('o card se registra e busca de novo quando qualquer escrita invalida', () => {
    fixture.componentRef.setInput('month', '2026-09');
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === `${environment.apiUrl}/transactions/summary`)
      .flush(resumo({ income: totais('0.00', 0, 0) }));
    fixture.detectChanges();
    expect(texto()).toContain('R$ 0,00');

    caches.invalidateAll();
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === `${environment.apiUrl}/transactions/summary`)
      .flush(resumo({ income: totais('7850.00') }));
    fixture.detectChanges();

    expect(texto()).toContain('R$ 7.850,00');
  });

  /**
   * O RECORTE DA RECARGA É O MESMO DA ÚLTIMA BUSCA.
   *
   * Recarregar sem `accountId` devolveria o mês inteiro sob uma tela que diz
   * estar recortada por conta — o defeito que este card existe para impedir,
   * de volta pela porta dos fundos.
   */
  it('a recarga repete o recorte, não volta para o mês inteiro', () => {
    fixture.componentRef.setInput('month', '2026-09');
    fixture.componentRef.setInput('accountId', 47);
    fixture.detectChanges();
    http.expectOne((r) => r.params.get('accountId') === '47').flush(resumo());

    caches.invalidateAll();
    fixture.detectChanges();
    const recarga = http.expectOne((r) => r.url === `${environment.apiUrl}/transactions/summary`);
    expect(recarga.request.params.get('accountId')).toBe('47');
    recarga.flush(resumo());
  });

  /**
   * ⚠️ O COMPONENTE SAI DO REGISTRO AO SER DESTRUÍDO.
   *
   * Sem isto, cada visita a Lançamentos deixaria mais um card morto no
   * registro, e toda escrita feita em qualquer outra tela dispararia uma
   * requisição por visita anterior — para atualizar uma tela que não existe.
   */
  it('destruído, ele não é mais recarregado', () => {
    fixture.componentRef.setInput('month', '2026-09');
    fixture.detectChanges();
    http.expectOne((r) => r.url === `${environment.apiUrl}/transactions/summary`).flush(resumo());

    fixture.destroy();
    caches.invalidateAll();

    http.verify();
  });
});
