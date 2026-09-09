import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { lerScss } from '../../../shared/testing/scss-sources';
import { environment } from '../../../../environments/environment';
import {
  PatrimonySnapshot,
  SnapshotClassValue,
  SnapshotMonthlyGain,
} from '../../../core/models/patrimony.models';
import { PatrimonySeriesComponent } from './patrimony-series.component';
import { figurasSemIdioma, figurasSobrescritas } from '../../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../../shared/testing/card-guard';

/**
 * As frases são as que a API manda HOJE, copiadas de `BASIS_LABELS` e de
 * `doesNotAnswerFor` no `aloca-api`. Estavam congeladas numa versão que a API
 * deixou de mandar quando `doesNotAnswer` passou a ser derivado do conteúdo de
 * cada ponto — a fixture seguia verde descrevendo um texto que não existe
 * mais, que é teste passando sobre contrato que mudou.
 *
 * `composition` não é enfeite: é o que faz o componente saber quais meses têm
 * posição sem cotação, e a legenda da série é derivada dela.
 */
function classe(assetClass: SnapshotClassValue['assetClass'], value: string): SnapshotClassValue {
  return { assetClass, value, valuation: 'COST', pricedPositions: 0, positionsAtCost: 0 };
}

function snapshot(month: string, acao: string, total: string): PatrimonySnapshot {
  return {
    referenceMonth: `${month}-01`,
    basis: 'COST',
    answers: 'Quanto eu aportei ao longo do tempo',
    doesNotAnswer: 'Quanto meu patrimônio rendeu — isso exige preço de mercado (basis MARKET)',
    cutoffDate: `${month}-31`,
    total,
    byClass: [
      classe('ACAO', acao),
      classe('BDR', '0.00'),
      classe('CRIPTO', '0.00'),
      classe('RENDA_FIXA', '0.00'),
    ],
    composition: {
      valuation: 'COST',
      pricedPositions: 0,
      positionsAtCost: 1,
      priceAsOf: null,
    },
    priceSource: null,
    capturedAt: '2026-08-01T03:00:00.000Z',
  };
}

describe('PatrimonySeriesComponent', () => {
  let fixture: ComponentFixture<PatrimonySeriesComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(PatrimonySeriesComponent);
    http = TestBed.inject(HttpTestingController);
  });

  /**
   * DUAS consultas por carregamento, uma por base — e é assim de propósito.
   *
   * A série desenhada é a da base selecionada; a contagem da OUTRA é o que
   * permite comparar os tamanhos — e desde 30/08/2026 essa comparação mudou
   * de significado: era "a de mercado é curta porque só é capturável", e
   * virou "faltam meses e dá para reconstruir". Pedir as duas numa consulta
   * só devolveria dois pontos por mês sem dizer qual é qual.
   */
  function render(cost: PatrimonySnapshot[], market: PatrimonySnapshot[] = []): string {
    fixture.detectChanges();
    const requests = http.match((r) => r.url === `${environment.apiUrl}/patrimony/snapshots`);
    for (const request of requests) {
      request.flush(request.request.params.get('basis') === 'MARKET' ? market : cost);
    }
    fixture.detectChanges();
    // A GUARDA DO POSTO, em toda renderização deste arquivo: dinheiro fora
    // de slot de figura, e corpo do posto decidido por regra de componente.
    expect(figurasSemIdioma(fixture.nativeElement as HTMLElement)).toEqual([]);
    expect(figurasSobrescritas(fixture.nativeElement as HTMLElement)).toEqual([]);
    expect(superficiesForaDoCartao(fixture.nativeElement as HTMLElement)).toEqual([]);
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/ /g, ' ');
  }

  it('exibe a pergunta que o número responde e a que ele NÃO responde', () => {
    // O rótulo vem da API, ponto a ponto: um gráfico ascendente a custo é
    // lido como rendimento por quem não tem essa frase à vista.
    const text = render([snapshot('2026-01', '10000.00', '10000.00')]);

    expect(text).toContain('Quanto eu aportei ao longo do tempo');
    expect(text).toContain('Não responde:');
    expect(text).toContain('Quanto meu patrimônio rendeu');
  });

  it('explica por que o total difere do da Início, em vez de esconder', () => {
    const text = render([snapshot('2026-01', '10000.00', '10000.00')]);

    // A divergência continua dita; o que mudou é a RAZÃO. Era "a Início soma
    // base mista", e desde a cotação de ação ela declara a composição dela —
    // a diferença que sobra é de DATA (estado de hoje contra fechamento do
    // mês), não de base não declarada.
    expect(text).toContain('O total da tela de Início pode diferir');
    expect(text).toContain('o ponto é o fechamento do mês');
  });

  it('série a CUSTO não ganha alerta de posição a custo', () => {
    const text = render([snapshot('2026-01', '10000.00', '10000.00')]);

    // Numa série a custo isso é o estado NORMAL, e `answers` já o declara.
    // Aviso que aparece sempre é aviso que se aprende a ignorar.
    expect(text).not.toContain('desta série têm posição SEM cotação');
  });

  it('sem série, oferece a reconstrução e diz que não há disparo automático', () => {
    const text = render([]);

    expect(text).toContain('não há disparo automático configurado');
    expect(text).toContain('Reconstruir série');
  });

  it('mostra o aviso de meses obsoletos e oferece o backfill', () => {
    render([snapshot('2026-01', '10000.00', '10000.00')]);

    const component = fixture.componentInstance as unknown as { capture(): void };
    component.capture();
    http.expectOne(`${environment.apiUrl}/patrimony/snapshots`).flush({
      snapshot: snapshot('2026-08', '11000.00', '11000.00'),
      staleMonthsWarning:
        'O ledger de 2026-01 mudou, então os 6 mês(es) seguintes que já têm snapshot também estão desatualizados.',
    });
    // A recarga depois da captura também pede as duas bases.
    for (const request of http.match(
      (r) => r.url === `${environment.apiUrl}/patrimony/snapshots`,
    )) {
      request.flush([]);
    }
    fixture.detectChanges();

    const text = ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/ /g, ' ');
    // Sem isto o gráfico desenharia pontos que mentem.
    expect(text).toContain('também estão desatualizados');
    expect(text).toContain('Reconstruir agora');
  });

  /**
   * "FECHAR O MÊS" ESTAVA EM INGLÊS.
   *
   * O `<input type="month">` nativo escreve "August 2026" no Chrome: o campo
   * usa o locale do NAVEGADOR, não o da página, e `lang="pt-BR"` no <html>
   * não o alcança. O projeto já tinha decidido isso — `app-month-picker`
   * existe exatamente por essa razão, com teste próprio, e já servia
   * Lançamentos, Orçamento e Fiscal. Este campo só não tinha sido convertido.
   */
  describe('escolha do mês a fechar', () => {
    it('usa o seletor do projeto, em português', () => {
      render([]);
      const root = fixture.nativeElement as HTMLElement;

      expect(root.querySelector('app-month-picker')).not.toBeNull();
      // O rótulo do gatilho é o mês por extenso, em pt-BR.
      expect(root.querySelector('app-month-picker')?.textContent ?? '').toMatch(
        /janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro/i,
      );
    });

    it('TESTE PELO NEGATIVO: o campo nativo de mês some daqui', () => {
      // Enquanto o `<input type="month">` estiver na árvore, o texto em inglês
      // volta em qualquer navegador cujo idioma não seja português.
      render([]);
      const root = fixture.nativeElement as HTMLElement;
      const capture = root.querySelector('.capture');

      expect(capture?.querySelector('input[type="month"]')).toBeNull();
    });
  });

  /**
   * ⚠️ O VAZIO DA SÉRIE CONTRADIZIA O BLOCO DE CIMA.
   *
   * O patrimônio total mostra o ganho do mês, que só existe a MERCADO; a
   * série abre a CUSTO, e o vazio dizia "nenhum mês gravado ainda" sem dizer
   * de qual base falava. As duas frases eram verdadeiras e liam como
   * conflito — achado na passada visual de 03/09/2026 contra `design/telas/`.
   *
   * A correção NÃO foi trocar o default para MARKET: a série a custo é a que
   * SEMPRE existe (reconstruível do ledger), enquanto a de mercado depende do
   * provedor e pode ser curta ou vazia. Abrir na de mercado esconderia a
   * série completa de quem tem cotação e mostraria gráfico vazio para quem
   * não reconstruiu. O que faltava era a frase dizer de que base ela fala.
   */
  describe('o vazio nomeia a própria base', () => {
    it('diz de qual base fala, e aponta a outra quando ela tem meses', () => {
      const text = render(
        [],
        [snapshot('2026-01', '10000.00', '10000.00'), snapshot('2026-02', '11000.00', '11000.00')],
      );

      expect(text).toContain('na série a custo');
      expect(text).toContain('2 meses');
      expect(text).toContain('é dela que sai o ganho do mês');
    });

    it('TESTE PELO NEGATIVO: sem meses na outra base, não aponta nada', () => {
      // Frase que aparece sempre deixa de ser lida — e aqui ela não teria o
      // que apontar.
      const text = render([], []);

      expect(text).toContain('na série a custo');
      expect(text).not.toContain('é dela que sai o ganho do mês');
    });
  });
});

/**
 * DUAS SÉRIES, NUNCA UMA LINHA QUE MUDA DE BASE NO MEIO.
 *
 * O degrau entre "quanto eu aportei" e "quanto vale" pareceria rendimento,
 * e é exatamente para impedir isso que o campo `basis` existe desde o
 * primeiro ponto gravado.
 *
 * A série a mercado NASCIA CURTA por construção: a de custo se reconstrói do
 * ledger inteiro, e a de mercado só era capturável um fechamento por vez.
 * Desde 30/08/2026 as duas se reconstroem — a de mercado do FECHAMENTO de
 * cada mês —, e a diferença de tamanho deixou de ser estado correto para
 * virar trabalho pendente, com botão. A tela continua tendo que dizer o que
 * a diferença significa; o que mudou é o que ela significa.
 */
describe('PatrimonySeriesComponent — as duas bases', () => {
  let fixture: ComponentFixture<PatrimonySeriesComponent>;
  let http: HttpTestingController;

  /** Ponto a mercado INTEIRAMENTE cotado: a frase derivada não fala em custo. */
  const mercado = (month: string, total: string): PatrimonySnapshot => ({
    ...snapshot(month, total, total),
    basis: 'MARKET',
    answers:
      'Quanto meu patrimônio valia no fechamento do mês — ações a preço de mercado, renda fixa a modelo',
    doesNotAnswer:
      'Quanto eu aportei (para isso, a série a custo, basis COST). A série a mercado é reconstruída do fechamento de cada mês, então ela depende do provedor de preço ter o histórico daquele papel; o preço é o do último pregão até o fechamento, em 2026-09-14.',
    composition: {
      valuation: 'MARKET',
      pricedPositions: 2,
      positionsAtCost: 0,
      priceAsOf: '2026-09-14',
    },
    priceSource: 'HISTORICAL_SERIES',
  });

  /**
   * O ponto CAPTURADO: preço do dia em que a linha foi escrita, não o
   * fechamento do mês. Só existe em pontos gravados antes de a reconstrução
   * existir, e é o que a série pode misturar sem que a curva mostre.
   */
  const mercadoCapturado = (month: string, total: string): PatrimonySnapshot => ({
    ...mercado(month, total),
    doesNotAnswer:
      'Quanto eu aportei (para isso, a série a custo, basis COST). A série a mercado é reconstruída do fechamento de cada mês, então ela depende do provedor de preço ter o histórico daquele papel; o preço usado é de 2026-09-14, que pode não ser o do fechamento do mês.',
    priceSource: 'CAPTURE',
  });

  /** Ponto a mercado com parte a CUSTO — o caso que a legenda única escondia. */
  const mercadoMisto = (month: string, total: string): PatrimonySnapshot => ({
    ...mercado(month, total),
    doesNotAnswer:
      'Quanto eu aportei (para isso, a série a custo, basis COST). A série a mercado é reconstruída do fechamento de cada mês, então ela depende do provedor de preço ter o histórico daquele papel; 2 posição(ões) sem cotação entrou(aram) pelo CUSTO, então esta parte do total não é preço de mercado; o preço é o do último pregão até o fechamento, em 2026-09-14.',
    composition: {
      valuation: 'MISTA',
      pricedPositions: 1,
      positionsAtCost: 2,
      priceAsOf: '2026-09-14',
    },
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(PatrimonySeriesComponent);
    http = TestBed.inject(HttpTestingController);
  });

  function flush(cost: PatrimonySnapshot[], market: PatrimonySnapshot[]): string {
    for (const request of http.match(
      (r) => r.url === `${environment.apiUrl}/patrimony/snapshots`,
    )) {
      request.flush(request.request.params.get('basis') === 'MARKET' ? market : cost);
    }
    fixture.detectChanges();
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/ /g, ' ');
  }

  function setBasis(basis: 'COST' | 'MARKET'): void {
    (fixture.componentInstance as unknown as { setBasis(b: string): void }).setBasis(basis);
  }

  const COST = [
    snapshot('2026-01', '1000.00', '1000.00'),
    snapshot('2026-02', '2000.00', '2000.00'),
  ];
  const MARKET = [mercado('2026-07', '3000.00')];

  it('pede as duas bases em consultas SEPARADAS, uma por base', () => {
    // Pedir as duas juntas devolveria dois pontos por mês sem dizer qual é
    // qual — e é dessa mistura que o campo `basis` protege.
    fixture.detectChanges();
    const bases = http
      .match((r) => r.url === `${environment.apiUrl}/patrimony/snapshots`)
      .map((r) => r.request.params.get('basis'));

    expect(bases.sort()).toEqual(['COST', 'MARKET']);
  });

  it('desenha UMA base por vez: trocar troca a série inteira', () => {
    fixture.detectChanges();
    flush(COST, MARKET);
    // A custo, o rótulo é o da série a custo.
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Quanto eu aportei ao longo do tempo',
    );

    setBasis('MARKET');
    const text = flush(COST, MARKET);

    expect(text).toContain('Quanto meu patrimônio valia no fechamento do mês');
    // E o rótulo da outra base saiu junto com a série dela.
    expect(text).not.toContain('Quanto eu aportei ao longo do tempo');
  });

  it('série mais curta virou TRABALHO PENDENTE, não estado esperado', () => {
    // Enquanto a série a mercado só era capturável, um ponto ao lado de dois
    // era o estado correto e a tela explicava. Agora as duas se reconstroem:
    // chamar isso de esperado explicaria como natural um estado que tem
    // conserto de um clique.
    fixture.detectChanges();
    flush(COST, MARKET);
    setBasis('MARKET');
    const text = flush(COST, MARKET);

    // Plural resolvido: a contagem está na mesma frase.
    expect(text).toContain('A série a mercado tem 1 mês,');
    expect(text).not.toContain('mês(es)');
    expect(text).toContain('2 da série a custo');
    expect(text).toContain('As duas se reconstroem');
    expect(text).not.toContain('esperado, não erro');
    expect(text).toContain('Reconstruir a série a mercado');
  });

  it('TESTE PELO NEGATIVO: com as duas do mesmo tamanho, a explicação some', () => {
    fixture.detectChanges();
    flush(COST, [mercado('2026-01', '1000.00'), mercado('2026-02', '2000.00')]);
    setBasis('MARKET');
    const text = flush(COST, [mercado('2026-01', '1000.00'), mercado('2026-02', '2000.00')]);

    expect(text).not.toContain('As duas se reconstroem');
  });

  it('série a mercado VAZIA agora OFERECE reconstruir — ela passou a ser reconstruível', () => {
    // O texto antigo dizia que não era reconstruível e mandava gravar um mês
    // por vez. Era verdade enquanto o preço de um mês passado não existia no
    // sistema; hoje é a instrução errada.
    fixture.detectChanges();
    flush(COST, []);
    setBasis('MARKET');
    const text = flush(COST, []);

    expect(text).not.toContain('não é reconstruível');
    expect(text).toContain('Reconstruir série a mercado');
    expect(text).toContain('provedor de preço');
  });

  it('a RECONSTRUÇÃO pede a base que está na tela, não sempre a de custo', () => {
    // Até 30/08/2026 o botão mandava sempre COST, porque MARKET era
    // recusado. Reconstruir olhando o gráfico a mercado tem que reconstruir
    // o que está na tela.
    fixture.detectChanges();
    flush(COST, MARKET);
    setBasis('MARKET');
    flush(COST, MARKET);

    (fixture.componentInstance as unknown as { backfill(): void }).backfill();
    const request = http.expectOne(`${environment.apiUrl}/patrimony/snapshots/backfill`);

    expect((request.request.body as { basis?: string }).basis).toBe('MARKET');
    request.flush({
      monthsCaptured: 1,
      monthsRecalculated: 0,
      from: '2026-07-01',
      to: '2026-07-01',
      snapshots: MARKET,
    });
  });

  it('os papéis SEM PREÇO aparecem com a razão de cada um', () => {
    // A posição está DENTRO do total, pelo custo. Num número apresentado
    // como "a mercado", isso é exatamente o que não pode ficar implícito — e
    // a nota vem pronta da API, que é quem sabe distinguir "não era
    // negociado" de "sumiu do provedor".
    fixture.detectChanges();
    flush(COST, MARKET);
    setBasis('MARKET');
    flush(COST, MARKET);

    (fixture.componentInstance as unknown as { backfill(): void }).backfill();
    http.expectOne(`${environment.apiUrl}/patrimony/snapshots/backfill`).flush({
      monthsCaptured: 1,
      monthsRecalculated: 0,
      from: '2026-07-01',
      to: '2026-07-01',
      snapshots: MARKET,
      historyGaps: [
        {
          ticker: 'ASAI3',
          reason: 'NOT_LISTED_YET',
          note: 'ASAI3 ainda não era negociado em 2020-11-30 — a primeira negociação conhecida é 2021-03-01.',
        },
        {
          ticker: 'ZZZZ99',
          reason: 'UNKNOWN_TICKER',
          note: 'O provedor não conhece ZZZZ99. As posições deste papel entram pelo custo.',
        },
      ],
    });
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Papéis que entraram pelo custo');
    // As duas razões, com as notas da API — não um resumo que as igualaria:
    // uma não pede providência nenhuma, a outra pede conferir o ticker.
    expect(text).toContain('ainda não era negociado');
    expect(text).toContain('O provedor não conhece ZZZZ99');
  });

  it('o ponto CAPTURADO é declarado — ele não é comparável com os reconstruídos', () => {
    const MISTURA = [mercadoCapturado('2026-01', '1000.00'), mercado('2026-02', '2000.00')];
    fixture.detectChanges();
    flush(COST, MISTURA);
    setBasis('MARKET');
    const text = flush(COST, MISTURA);

    // A curva não mostra a diferença: um ponto capturado em setembro com a
    // quantidade de julho desenha igual a um reconstruído do fechamento.
    expect(text).toContain('1 de 2 meses desta série foi CAPTURADO');
    expect(text).not.toContain('mês(es)');
    expect(text).toContain('preço de outro dia');
  });

  it('TESTE PELO NEGATIVO: série inteiramente reconstruída não fala em captura', () => {
    fixture.detectChanges();
    flush(COST, MARKET);
    setBasis('MARKET');
    const text = flush(COST, MARKET);

    expect(text).not.toContain('CAPTURADOS');
    expect(text).not.toContain('preço de outro dia');
  });

  /**
   * O DEFEITO QUE ESTE BLOCO EXISTE PARA IMPEDIR: a legenda do gráfico saía de
   * `snapshots()[0]` e valia por todos os meses. Com `doesNotAnswer` derivado
   * por ponto na API, ela mentia nos DOIS sentidos — escondia as posições a
   * custo dos meses que as tinham, e as inventava nos meses limpos.
   */
  describe('o qualificador fica colado no valor que ele qualifica', () => {
    const MISTO = [mercado('2026-01', '1000.00'), mercadoMisto('2026-02', '2000.00')];

    it('a frase do PRIMEIRO ponto não vira legenda da série', () => {
      fixture.detectChanges();
      flush(COST, MISTO);
      setBasis('MARKET');
      const text = flush(COST, MISTO);

      // O ponto 1 é limpo; a série tem um mês com 2 posições sem cotação. A
      // frase dele não pode ser o que se lê sobre o gráfico inteiro.
      const legenda = text.slice(0, text.indexOf('Janeiro'));
      expect(legenda).not.toContain('posição(ões) sem cotação entrou(aram)');
    });

    it('a série declara QUANTOS meses têm posição a custo', () => {
      fixture.detectChanges();
      flush(COST, MISTO);
      setBasis('MARKET');
      const text = flush(COST, MISTO);

      // Afirmação derivada de TODOS os pontos, não a frase de um promovida.
      expect(text).toContain('1 de 2 meses');
      expect(text).toContain('preço mais antigo usado na série é de 2026-09-14');
    });

    it('cada mês carrega a valorização DELE, na linha dele', () => {
      fixture.detectChanges();
      flush(COST, MISTO);
      setBasis('MARKET');
      const text = flush(COST, MISTO);

      const janeiro = text.slice(text.indexOf('Janeiro'), text.indexOf('Fevereiro'));
      const fevereiro = text.slice(text.indexOf('Fevereiro'));

      expect(janeiro).toContain('a preço');
      expect(janeiro).not.toContain('sem cotação');
      expect(fevereiro).toContain('mista');
      expect(fevereiro).toContain('2 sem cotação');
    });
  });
});

/**
 * A DECOMPOSIÇÃO DO MÊS NA TELA.
 *
 * A curva a mercado sobe por dois motivos que não se parecem em nada — o dono
 * aportou, ou o patrimônio rendeu. A coluna separa os dois, e o desenho pesa
 * onde o número NÃO existe: a razão da recusa fica na célula, em texto, nunca
 * um traço mudo.
 */
describe('PatrimonySeriesComponent — o ganho do mês', () => {
  let fixture: ComponentFixture<PatrimonySeriesComponent>;
  let http: HttpTestingController;

  const ganho = (over: Partial<SnapshotMonthlyGain> = {}): SnapshotMonthlyGain => ({
    previousMonth: '2026-06-01',
    startValue: '10000.00',
    endValue: '11500.00',
    netFlow: '1000.00',
    value: '500.00',
    refusedBecause: null,
    // 500 sobre 10.000 de início — escala 2, pontos percentuais, como a API
    // manda. O `%` é da frase, nunca do valor.
    percent: '5.00',
    percentRefusedBecause: null,
    // ⚠️ As frases são as MEDIDAS contra a API real em 09/09/2026, não
    // inventadas: fixture com texto plausível deixa passar quebra de layout
    // que só o texto de verdade produz.
    benchmark: {
      index: 'CDI' as const,
      scopeLabel: 'a carteira inteira, renda fixa incluída',
      indexPercent: '1.04',
      percentOfIndex: '480.77',
      refusedBecause: null,
      doesNotAnswer:
        'R$ 2.020,00 dos R$ 12.170,00 comparados estão em renda fixa, e a parte indexada ao CDI tende a reportar a própria taxa contratada. E o CDI não tem data-ex: provento que você não lançou sai da carteira sem ser contado, então esta comparação puxa para baixo, sempre no mesmo sentido.',
    },
    doesNotAnswer:
      'O ganho NÃO inclui dividendos e JCP: eles não são registrados como saída da carteira, então na data-ex o preço cai, a posição não muda e o ganho sai menor exatamente pelo valor do provento.',
    ...over,
  });

  const ponto = (
    month: string,
    total: string,
    gain: SnapshotMonthlyGain | undefined,
  ): PatrimonySnapshot => ({
    ...snapshot(month, total, total),
    basis: 'MARKET',
    answers:
      'Quanto meu patrimônio valia no fechamento do mês — ações a preço de mercado, renda fixa a modelo',
    composition: {
      valuation: 'MARKET',
      pricedPositions: 2,
      positionsAtCost: 0,
      priceAsOf: `${month}-28`,
    },
    priceSource: 'HISTORICAL_SERIES',
    monthlyGain: gain,
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(PatrimonySeriesComponent);
    http = TestBed.inject(HttpTestingController);
  });

  function desenha(market: PatrimonySnapshot[], cost: PatrimonySnapshot[] = []): HTMLElement {
    fixture.detectChanges();
    for (const request of http.match(
      (r) => r.url === `${environment.apiUrl}/patrimony/snapshots`,
    )) {
      request.flush(request.request.params.get('basis') === 'MARKET' ? market : cost);
    }
    fixture.detectChanges();
    (fixture.componentInstance as unknown as { setBasis(b: string): void }).setBasis('MARKET');
    for (const request of http.match(
      (r) => r.url === `${environment.apiUrl}/patrimony/snapshots`,
    )) {
      request.flush(request.request.params.get('basis') === 'MARKET' ? market : cost);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const CALCULADOS = [
    ponto(
      '2026-06',
      '10000.00',
      ganho({
        previousMonth: null,
        value: null,
        refusedBecause:
          'Este é o primeiro mês da série a mercado: não há ponto anterior para comparar, e ganho precisa de dois.',
        // ⚠️ Sem ganho não há taxa a recusar: a API deixa
        // `percentRefusedBecause` NULO aqui, e é essa regra que impede a tela
        // de escrever duas explicações para o mesmo buraco.
        percent: null,
        percentRefusedBecause: null,
        benchmark: null,
      }),
    ),
    ponto('2026-07', '11500.00', ganho()),
  ];

  it('a coluna existe a MERCADO, com o valor e o fluxo do mês', () => {
    const el = desenha(CALCULADOS);
    const cabecalhos = [...el.querySelectorAll('th')].map((th) => th.textContent?.trim());

    expect(cabecalhos).toContain('Ganho do mês');
    const celula = el.querySelectorAll('td.gain')[1];
    expect(celula.textContent).toContain('500,00');
    // O fluxo ao lado é o que impede ler "subiu 1.500" como rendimento.
    expect(celula.textContent).toContain('1.000,00');
  });

  it('a TAXA sai formatada em pt-BR, com o % na frase — nunca o decimal cru', () => {
    // A API manda `"5.00"`: string de contrato, com ponto. Cru, ele põe duas
    // convenções na mesma coluna em que `R$ 11.500,00` já usa vírgula.
    const el = desenha(CALCULADOS);
    const taxa = el.querySelectorAll('td.gain')[1].querySelector('.rate');

    expect(taxa?.textContent?.trim()).toBe('5%');
    expect(taxa?.textContent).not.toContain('5.00');
  });

  /**
   * ⚠️ **A SEPARAÇÃO ENTRE A PALAVRA E A TAXA É CSS, E NENHUM DOM DE TESTE A
   * VÊ** — foi preciso abrir a tela.
   *
   * Medido em 09/09/2026: a célula saía `+ R$ 163,46 ganho0,92%`. O Angular
   * compila com `preserveWhitespaces: false` e come o espaço entre o
   * `<app-signed-value />` e o `<span class="rate">` seguinte; o `· fluxo` ao
   * lado escapa porque o espaço dele mora DENTRO do span. É o mesmo defeito
   * de `"Ver o cartãoVer faturas"` em Faturas, e o conserto é o mesmo: de
   * ESPAÇAMENTO, não de texto — pôr um `·` ali faria a taxa ler como um
   * terceiro item da lista em vez de qualificar o ganho.
   *
   * O teste lê o SCSS, que é o precedente da casa (`figure-face.spec.ts`)
   * para regra que nenhum DOM de teste exercita.
   */
  it('a taxa não gruda na palavra do ganho — a margem existe no SCSS', async () => {
    const fontes = await lerScss();
    const [, arquivo] =
      Object.entries(fontes).find(([caminho]) =>
        caminho.endsWith('patrimony-series.component.scss'),
      ) ?? [];
    const regra = /\.rate\s*\{[^}]*\}/.exec(arquivo ?? '')?.[0] ?? '';

    expect(regra).toContain('margin-left');
  });

  it('a taxa apara zeros e respeita a escala 2', () => {
    const el = desenha([CALCULADOS[0], ponto('2026-07', '11500.00', ganho({ percent: '0.92' }))]);

    expect(el.querySelectorAll('td.gain')[1].querySelector('.rate')?.textContent?.trim()).toBe(
      '0,92%',
    );
  });

  /**
   * O QUARTO ESTADO NA CÉLULA: ganho verdadeiro, taxa não apurável.
   */
  describe('ganho com taxa não apurável', () => {
    const RAZAO =
      'Não dá para calcular a rentabilidade de 2026-07: o valor de início vale 0,00 e a razão não existe.';
    const SEM_TAXA = [
      CALCULADOS[0],
      ponto('2026-07', '11500.00', ganho({ percent: null, percentRefusedBecause: RAZAO })),
    ];

    it('mostra o valor em reais E a razão da taxa, por extenso', () => {
      const celula = desenha(SEM_TAXA).querySelectorAll('td.gain')[1];

      expect(celula.textContent).toContain('500,00');
      expect(celula.querySelector('.rate-refused')?.textContent?.trim()).toBe(RAZAO);
    });

    it('TESTE PELO NEGATIVO: NÃO é recusa — sem `.refused` e sem alerta', () => {
      // A linha tem número: uma marca de atenção diria que o mês falhou.
      const celula = desenha(SEM_TAXA).querySelectorAll('td.gain')[1];

      expect(celula.querySelector('.refused')).toBeNull();
      expect(celula.querySelector('.ui-alert')).toBeNull();
      // E nem some nem vira traço mudo.
      expect(celula.querySelector('.rate')).toBeNull();
      expect(celula.textContent).not.toContain('—');
    });

    it('a ressalva do rodapé deixa de nomear a taxa quando taxa nenhuma saiu', () => {
      // Nomear uma taxa que a tabela não mostra é a mesma classe de defeito
      // da coluna vazia: promete um número que não está lá.
      const semTaxa = desenha(SEM_TAXA).querySelector('.gain-caveats')?.textContent ?? '';
      const comTaxa = desenha(CALCULADOS).querySelector('.gain-caveats')?.textContent ?? '';

      expect(semTaxa).toContain('O que o ganho não vê');
      expect(comTaxa).toContain('O que o ganho e a taxa não veem');
    });
  });

  /**
   * A COMPARAÇÃO COM O CDI NA TABELA — e o recorte que ela NÃO faz.
   */
  describe('a comparação com o CDI', () => {
    it('a célula mostra o número, e ele vai pelo `| decimal`', () => {
      const celula = desenha(CALCULADOS).querySelectorAll('td.gain')[1];

      expect(celula.querySelector('.bench')?.textContent?.trim()).toBe('480,77% do CDI');
      expect(celula.textContent).not.toContain('480.77');
    });

    it('⚠️ a RECUSA não desce para a linha: ela é deduplicada no rodapé', () => {
      // As razões são quase sempre as mesmas em todos os meses, e a frase da
      // API tem umas trezentas letras. Repetida em cinquenta linhas ela vira o
      // defeito que `gainCaveats` já corrigiu aqui uma vez.
      const RECUSA =
        'R$ 9.500,00 dos R$ 12.500,00 deste mês estão em renda fixa, que é a maior parte do que seria comparado.';
      const semNumero = {
        ...ganho().benchmark!,
        indexPercent: null,
        percentOfIndex: null,
        refusedBecause: RECUSA,
      };
      const el = desenha([
        CALCULADOS[0],
        ponto('2026-07', '11500.00', ganho({ benchmark: semNumero })),
        ponto('2026-08', '12000.00', ganho({ benchmark: semNumero })),
      ]);

      // Nenhuma célula carrega a frase…
      for (const celula of el.querySelectorAll('td.gain')) {
        expect(celula.textContent).not.toContain('maior parte do que seria comparado');
      }
      // …e o rodapé a traz UMA vez, mesmo com dois meses recusados.
      const itens = [...el.querySelectorAll('.bench-caveats li')];
      expect(itens.filter((li) => li.textContent?.includes('maior parte'))).toHaveLength(1);
    });

    it('⚠️ RECUSADA: o rodapé traz a recusa e NÃO a ressalva — elas se repetiriam', () => {
      const RECUSA =
        'R$ 9.500,00 dos R$ 12.500,00 deste mês estão em renda fixa, que é a maior parte do que seria comparado.';
      const el = desenha([
        CALCULADOS[0],
        ponto(
          '2026-07',
          '11500.00',
          ganho({
            benchmark: {
              ...ganho().benchmark!,
              indexPercent: null,
              percentOfIndex: null,
              refusedBecause: RECUSA,
            },
          }),
        ),
      ]);
      const itens = [...el.querySelectorAll('.bench-caveats li')].map((li) => li.textContent ?? '');

      expect(itens).toHaveLength(1);
      expect(itens[0]).toContain('maior parte do que seria comparado');
      expect(itens[0]).not.toContain('data-ex');
    });

    it('sem número nenhum, o rodapé muda de título e EXPLICA a ausência', () => {
      // Sem ele a coluna teria um buraco que parece defeito de carregamento.
      const semNumero = {
        ...ganho().benchmark!,
        indexPercent: null,
        percentOfIndex: null,
        refusedBecause: 'A série do CDI não está disponível agora.',
      };
      const el = desenha([
        CALCULADOS[0],
        ponto('2026-07', '11500.00', ganho({ benchmark: semNumero })),
      ]);

      expect(el.querySelector('.bench-caveats')?.textContent).toContain(
        'Por que não há comparação com o CDI',
      );
    });

    it('com número, o rodapé fala do que a comparação NÃO diz', () => {
      const el = desenha(CALCULADOS);

      expect(el.querySelector('.bench-caveats')?.textContent).toContain(
        'O que a comparação com o CDI não diz',
      );
      expect(el.querySelector('.bench-caveats')?.textContent).toContain('data-ex');
    });

    it('⚠️ TESTE PELO NEGATIVO: sem benchmark em ponto nenhum, o bloco SOME', () => {
      const el = desenha([CALCULADOS[0], ponto('2026-07', '11500.00', ganho({ benchmark: null }))]);

      expect(el.querySelector('.bench-caveats')).toBeNull();
      expect(el.querySelector('td.gain .bench')).toBeNull();
    });

    it('⚠️ os dois blocos de rodapé são DISTINTOS — o seletor de um não pega o outro', () => {
      // `.gain-caveats li` chegou a casar os dois quando eles dividiam a
      // classe, e dois testes de contagem caíram na hora. É o defeito do
      // `.row` homônimo que a guarda de vocabulário já cobrou uma vez.
      const el = desenha(CALCULADOS);

      expect(el.querySelectorAll('.gain-caveats').length).toBe(1);
      expect(el.querySelectorAll('.bench-caveats').length).toBe(1);
      // "data-ex" NÃO serve para separar: as duas ressalvas falam do provento.
      // O que só existe na do benchmark é a fatia de renda fixa.
      expect(el.querySelector('.gain-caveats')?.textContent).not.toContain('renda fixa');
      expect(el.querySelector('.bench-caveats')?.textContent).toContain('renda fixa');
    });
  });

  it('TESTE PELO NEGATIVO: na série a CUSTO a coluna SOME, não fica vazia', () => {
    // Coluna vazia em toda linha parece defeito, e quem lê fica procurando
    // um número que nunca vem: a custo, a variação É o aporte.
    fixture.detectChanges();
    for (const request of http.match(
      (r) => r.url === `${environment.apiUrl}/patrimony/snapshots`,
    )) {
      request.flush(
        request.request.params.get('basis') === 'MARKET'
          ? []
          : [snapshot('2026-06', '1000.00', '1000.00')],
      );
    }
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect([...el.querySelectorAll('th')].map((th) => th.textContent?.trim())).not.toContain(
      'Ganho do mês',
    );
    expect(el.querySelectorAll('td.gain').length).toBe(0);
  });

  it('a RECUSA aparece por extenso na célula — nunca um traço mudo', () => {
    const recusa =
      'A composição mudou entre 2026-06 e 2026-07: o mês anterior foi apurado como MISTA e este como MARKET.';
    const el = desenha([
      CALCULADOS[0],
      ponto(
        '2026-07',
        '11500.00',
        ganho({
          value: null,
          refusedBecause: recusa,
          percent: null,
          percentRefusedBecause: null,
          benchmark: null,
        }),
      ),
    ]);
    const celula = el.querySelectorAll('td.gain')[1];

    expect(celula.querySelector('.refused')?.textContent?.trim()).toBe(recusa);
    // Nem traço, nem motivo escondido em `title`: o que só aparece no hover
    // está escondido.
    expect(celula.textContent).not.toContain('—');
    expect(celula.querySelector('[title]')).toBeNull();
  });

  it('o PRIMEIRO ponto não é recusa: é ausência de mês anterior', () => {
    // Tratá-lo como recusa poria uma marca de atenção sobre o estado normal
    // de toda série que começa.
    const el = desenha(CALCULADOS);
    const primeira = el.querySelectorAll('td.gain')[0];

    expect(primeira.textContent).toContain('primeiro mês da série');
    expect(primeira.querySelector('.refused')).toBeNull();
  });

  it('ganho NEGATIVO é resultado, com cor semântica de negativo — não de alerta', () => {
    const el = desenha([CALCULADOS[0], ponto('2026-07', '9500.00', ganho({ value: '-500.00' }))]);
    const celula = el.querySelectorAll('td.gain')[1];

    expect(celula.querySelector('.ui-signed.is-negative')).not.toBeNull();
    // A palavra carrega o significado onde a cor não chega.
    expect(celula.textContent).toContain('perda');
    // E não é tratado como recusa nem como alerta.
    expect(celula.querySelector('.refused')).toBeNull();
    expect(celula.querySelector('.ui-alert')).toBeNull();
  });

  it('o VAZAMENTO DO PROVENTO aparece mesmo com TODOS os meses calculados', () => {
    // Um aviso que só aparecesse na recusa faria o número parecer limpo
    // justamente quando ele é usado.
    const el = desenha([CALCULADOS[0], ponto('2026-07', '11500.00', ganho())]);
    const bloco = el.querySelector('.gain-caveats');

    expect(bloco?.textContent).toContain('dividendos e JCP');
    expect(bloco?.textContent).toContain('data-ex');
  });

  it('a frase COMUM a todos os pontos aparece uma vez só, não repetida com a cláusula do mês', () => {
    // Como a API monta de verdade: a mesma sentença mais as cláusulas
    // daquele mês. Listar as duas repetia o parágrafo inteiro do provento na
    // tela — visto na validação —, e a cláusula que sobra é do mês, já
    // visível na coluna Valorização daquela linha.
    const base = ganho().doesNotAnswer;
    const comCusto = ganho({
      doesNotAnswer: `${base.replace(/\.$/, '')}; 1 posição(ões) deste mês entrou (aram) pelo custo nos dois pontos.`,
    });
    const el = desenha([
      CALCULADOS[0],
      ponto('2026-07', '11500.00', ganho()),
      ponto('2026-08', '12000.00', comCusto),
    ]);
    const itens = [...el.querySelectorAll('.gain-caveats li')];

    expect(itens.length).toBe(1);
    expect(itens[0].textContent).toContain('dividendos e JCP');
  });

  it('frases que NÃO se contêm aparecem todas — nenhuma vale por todos', () => {
    const comCusto = ganho({
      doesNotAnswer:
        'O ganho NÃO inclui dividendos e JCP: (…); 1 posição(ões) deste mês entrou (aram) pelo custo nos dois pontos.',
    });
    const el = desenha([
      CALCULADOS[0],
      ponto('2026-07', '11500.00', ganho()),
      ponto('2026-08', '12000.00', comCusto),
    ]);
    const itens = [...(el.querySelectorAll('.gain-caveats li') ?? [])];

    // Três pontos, duas frases distintas: as duas aparecem, cada uma uma vez.
    expect(itens.length).toBe(2);
    expect(itens.some((li) => li.textContent?.includes('pelo custo'))).toBe(true);
  });
});
