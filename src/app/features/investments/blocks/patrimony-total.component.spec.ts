import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { PatrimonyTotalComponent } from './patrimony-total.component';
import { CacheRegistry } from '../../../core/cache/server-cache';
import { figurasSemIdioma, figurasSobrescritas } from '../../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../../shared/testing/card-guard';

const WARNING =
  'Uma aplicação indexada ao CDI não pôde ser apurada até hoje: a série está publicada até ' +
  '2026-08-21. O patrimônio abaixo está apurado só até essa data.';

/**
 * O aviso de cobertura é `null` na maioria das respostas — e quando vem, ele é
 * a única coisa que impede o total de ser lido como definitivo. Teste que lê o
 * DOM: signal existir não prova que a tela mostra.
 */
/**
 * AS GUARDAS, LIGADAS NESTA RODADA. Este spec existia e não as chamava — o
 * `card-guard` e o `figure-guard` só valem onde rodam, e é o helper de render
 * de cada spec que os roda.
 */
function guardas(raiz: HTMLElement): void {
  expect({
    semIdioma: figurasSemIdioma(raiz),
    sobrescritas: figurasSobrescritas(raiz),
    foraDoCartao: superficiesForaDoCartao(raiz),
  }).toEqual({ semIdioma: [], sobrescritas: [], foraDoCartao: [] });
}

describe('PatrimonyTotalComponent', () => {
  let fixture: ComponentFixture<PatrimonyTotalComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PatrimonyTotalComponent);
  });

  function load(
    fixedIncomeCoverageWarning: string | null,
    monthlyGain: Record<string, unknown> | null = null,
  ): HTMLElement {
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/dashboard/summary`).flush({
      totalPatrimony: '19163.46',
      patrimonyBasis: 'MARKET',
      patrimonyComposition: {
        pricedPositions: 1,
        positionsAtCost: 0,
        fixedIncome: 'MODEL',
        oldestPriceAsOf: '2026-08-27T20:05:53.000Z',
        answers: 'Quanto meu patrimônio vale hoje',
        doesNotAnswer: 'Quanto eu aportei',
      },
      compositionByClass: [
        {
          assetClass: 'RENDA_FIXA',
          value: '19163.46',
          percentage: '100.00',
          valuation: 'MODEL',
        },
      ],
      taxLastMonth: null,
      fixedIncomeCoverageWarning,
      monthlyGain,
      generatedAt: '2026-08-26T12:00:00.000Z',
    });
    fixture.detectChanges();
    guardas(fixture.nativeElement as HTMLElement);
    return fixture.nativeElement as HTMLElement;
  }

  function text(element: HTMLElement): string {
    return (element.textContent ?? '').replace(/\u00a0/g, ' ');
  }

  it('exibe o aviso de cobertura como veio, junto do total', () => {
    const element = load(WARNING);

    expect(text(element)).toContain('R$ 19.163,46');
    expect(text(element)).toContain('publicada até 2026-08-21');
    expect(element.querySelector('.coverage')).not.toBeNull();
  });

  /**
   * O posto da escala vive no DOM porque o CSS não é observável aqui: o
   * `_base.scss` é folha global e o TestBed não a carrega. O que dá para
   * garantir por teste é que o herói se DECLARA apurado; o corpo que esse
   * posto produz foi conferido no navegador, nos dois temas.
   */
  it('o herói se declara no posto apurado, e o valor vem em partes', () => {
    const element = load(null);
    const figura = element.querySelector('.ui-figure')!;

    expect(figura.classList.contains('is-apurado')).toBe(true);
    // A moeda tem elemento próprio para poder ser rebaixada; o valor não.
    expect(figura.querySelector('.ui-money-cur')?.textContent?.trim()).toBe('R$');
    expect(figura.querySelector('.ui-money-val')?.textContent).toBe('19.163');
    // Os centavos saem em elemento próprio para o slot herói poder rebaixá-los;
    // juntos, os dois continuam sendo o valor inteiro.
    expect(figura.querySelector('.ui-money-cents')?.textContent).toBe(',46');
  });

  it('não inventa aviso quando não há nada a avisar', () => {
    const element = load(null);

    expect(text(element)).toContain('R$ 19.163,46');
    expect(element.querySelector('.coverage')).toBeNull();
  });

  /**
   * O GANHO DO MÊS, colado no total que ele qualifica.
   *
   * Ele vem PRONTO da API — o mesmo bloco que a série mostra mês a mês, na
   * mesma chamada que este componente já fazia. Derivá-lo do último ponto da
   * série criaria uma segunda fonte de verdade para o mesmo número.
   */
  describe('ganho do mês', () => {
    /** O benchmark REAL, medido contra a API por HTTP em 09/09/2026. */
    const BENCH = {
      index: 'CDI' as const,
      scopeLabel: 'a carteira inteira, renda fixa incluída',
      indexPercent: '1.04',
      percentOfIndex: '136.54',
      refusedBecause: null as string | null,
      doesNotAnswer:
        'R$ 2.020,00 dos R$ 12.170,00 comparados estão em renda fixa, e a parte indexada ao CDI tende a reportar a própria taxa contratada. E o CDI não tem data-ex: provento que você não lançou sai da carteira sem ser contado, então esta comparação puxa para baixo, sempre no mesmo sentido.',
    };

    const ganho = (over: Record<string, unknown> = {}) => ({
      referenceMonth: '2026-07-01',
      gain: {
        previousMonth: '2026-06-01',
        startValue: '10000.00',
        endValue: '11500.00',
        netFlow: '1000.00',
        value: '500.00',
        refusedBecause: null,
        // 500 sobre 10.000 de início. Escala 2, pontos percentuais, como a
        // API manda — o `%` é da frase.
        percent: '5.00',
        percentRefusedBecause: null,
        // ⚠️ Frases MEDIDAS contra a API real em 09/09/2026 — não plausíveis,
        // reais. Texto inventado deixa passar quebra de layout que só o de
        // verdade produz, e foi assim que os dois últimos defeitos desta série
        // chegaram à tela.
        benchmark: {
          index: 'CDI' as const,
          scopeLabel: 'a carteira inteira, renda fixa incluída',
          indexPercent: '1.04',
          percentOfIndex: '136.54',
          refusedBecause: null,
          doesNotAnswer:
            'R$ 2.020,00 dos R$ 12.170,00 comparados estão em renda fixa, e a parte indexada ao CDI tende a reportar a própria taxa contratada. E o CDI não tem data-ex: provento que você não lançou sai da carteira sem ser contado, então esta comparação puxa para baixo, sempre no mesmo sentido.',
        },
        doesNotAnswer:
          'O ganho NÃO inclui dividendos e JCP: na data-ex o preço cai e a posição não muda.',
        ...over,
      },
    });

    /**
     * ⚠️ O GANHO NOMEIA A SÉRIE DE ONDE VEM.
     *
     * Sem isso, "Ganho em julho" convivia com "Nenhum mês gravado ainda" do
     * bloco de evolução logo abaixo, que abre a CUSTO — as duas frases
     * verdadeiras e lidas como conflito. Visto na passada visual de
     * 03/09/2026.
     */
    it('diz que o ganho é da série a mercado', () => {
      // ⚠️ A asserção é sobre o RÓTULO DO GANHO, não sobre a página: o
      // carimbo do patrimônio já diz "a mercado" logo acima, e casar a
      // string solta fazia o teste passar com a palavra removida daqui —
      // medido por mutação.
      const host = load(null, ganho());
      const carimbo = [...host.querySelectorAll('.gain .ui-stamp')].map((e) =>
        (e.textContent ?? '').trim(),
      );
      expect(carimbo).toEqual(['Ganho em julho de 2026 · a mercado']);
    });

    it('mostra o ganho e o MÊS a que ele se refere', () => {
      // A série é reconstruída sob demanda: o último ponto pode não ser o mês
      // passado, e "ganho do mês" sem dizer qual seria o número certo com a
      // frase errada.
      const t = text(load(null, ganho()));

      expect(t).toContain('R$ 500,00');
      expect(t).toContain('julho de 2026');
    });

    it('a ressalva do provento sai COM o ganho, não no lugar dele', () => {
      const t = text(load(null, ganho()));

      expect(t).toContain('R$ 500,00');
      expect(t).toContain('dividendos');
    });

    it('recusa: mostra a razão da API, nunca um traço mudo', () => {
      const t = text(
        load(
          null,
          ganho({
            value: null,
            percent: null,
            // ⚠️ Nulo de propósito: quem explica aqui é `refusedBecause`, e
            // ler os dois campos duplicaria a frase na tela.
            percentRefusedBecause: null,
            benchmark: null,
            refusedBecause: 'A composição mudou entre os pontos.',
          }),
        ),
      );

      expect(t).toContain('não apurado');
      expect(t).toContain('A composição mudou entre os pontos.');
    });

    /**
     * ⚠️ NÃO haver mês anterior é o estado NORMAL de toda série que começa.
     * Uma linha dizendo isso seria ruído permanente para quem acabou de
     * montar a carteira — e é o erro fácil, porque `value` é nulo nos dois.
     */
    it('primeiro mês da série: NÃO diz nada sobre ganho', () => {
      const t = text(
        load(
          null,
          ganho({
            previousMonth: null,
            startValue: null,
            value: null,
            percent: null,
            percentRefusedBecause: null,
            benchmark: null,
            refusedBecause: 'Este é o primeiro mês da série a mercado.',
          }),
        ),
      );

      expect(t).not.toContain('Ganho em');
      expect(t).not.toContain('primeiro mês');
    });

    it('sem série a mercado, a tela segue igual ao que era', () => {
      const t = text(load(null, null));

      expect(t).toContain('R$ 19.163,46');
      expect(t).not.toContain('Ganho em');
    });

    /**
     * ⚠️ **A RECUSA DA PORCENTAGEM FOI REVOGADA, e pela mesma régua que a
     * criou.** Ela existia porque a razão entre início e fim seria o FRONT
     * fazendo cálculo financeiro — com os vazamentos do ganho escondidos
     * atrás de um número que parece exato. A API passou a apurá-la e a mandar
     * `percent`, então a tela RENDERIZA a taxa dela, que é a mesma regra do
     * `answers`: quando a API sabe a resposta, o front não recalcula.
     *
     * O que NÃO foi revogado é o argumento do viés — ele virou o desenho:
     * ver o teste da ressalva colada, abaixo.
     */
    it('a taxa vem da API, formatada em pt-BR e com o % na frase', () => {
      const pill = load(null, ganho({ percent: '0.92' })).querySelector('.rate');

      // `"0.92"` é string de contrato, com ponto. Cru, ele poria duas
      // convenções no mesmo card em que `R$ 19.163,46` já usa vírgula.
      expect(pill?.textContent).toContain('0,92%');
      expect(pill?.textContent).not.toContain('0.92');
    });

    it('a taxa apara o zero à direita — 5%, não 5,00%', () => {
      expect(load(null, ganho()).querySelector('.rate')?.textContent).toContain('5%');
    });

    /**
     * ⚠️ **A RESSALVA FICA COLADA NA PORCENTAGEM, e o motivo é o viés.**
     *
     * Numa razão o vazamento do provento é PIOR que no valor absoluto:
     * "R$ 500,00" se compara com os dividendos que a pessoa viu cair na
     * conta e dá para descontar de cabeça; "0,92%" não se compara com nada —
     * parece exato, e o dividendo some dentro dele sem deixar rastro. Em
     * rodapé, ela deixaria de qualificar o número que mais precisa dela.
     */
    it('com a comparação na tela, a ressalva nomeia os números', () => {
      expect(load(null, ganho()).querySelector('app-collapsible-note')?.textContent).toContain(
        'O que estes números não incluem',
      );
    });

    it('sem a comparação, a ressalva volta a nomear só os dois que existem', () => {
      // O resumo não pode prometer o que a tela não está mostrando.
      expect(
        load(null, ganho({ benchmark: null })).querySelector('app-collapsible-note')?.textContent,
      ).toContain('O que este ganho e esta taxa não incluem');
    });

    it('a ressalva fica COLADA nos números, no mesmo corpo do cartão', () => {
      // Não num rodapé qualquer da página: numa razão o viés do provento é
      // pior que num valor absoluto, e a ressalva precisa qualificar o número
      // que mais precisa dela.
      const host = load(null, ganho());
      const corpo = host.querySelector('.gain-summary')?.parentElement;

      expect(corpo?.querySelector('app-collapsible-note')).not.toBeNull();
      expect(corpo?.querySelector('.benchmark')).not.toBeNull();
    });

    /**
     * O QUARTO ESTADO: ganho verdadeiro, taxa não apurável.
     *
     * ⚠️ Não é falha do mês, e tratá-lo como recusa poria alerta sobre um
     * ponto que TEM número.
     */
    describe('ganho com taxa não apurável', () => {
      // ⚠️ A FRASE REAL, medida contra a API por HTTP em 09/09/2026 — fecha a
      // dívida que a rodada anterior declarou ("`percentRefusedBecause` nunca
      // foi visto vindo da API"). 215 caracteres, sem citar rota e sem mês em
      // ISO cru: o slot de 70ch a quebra em três linhas e não estoura nada.
      const RAZAO =
        'O dinheiro ficou investido só cerca de 0% do mês, e uma taxa apurada sobre tão pouco tempo não é comparável com a de um mês inteiro — o mesmo ganho em reais viraria uma porcentagem muito maior. O ganho em reais continua valendo.';
      const semTaxa = () =>
        ganho({
          startValue: '0.00',
          percent: null,
          percentRefusedBecause: RAZAO,
          benchmark: null,
        });

      it('mostra o ganho em reais E a razão da taxa, por extenso', () => {
        const host = load(null, semTaxa());

        expect(text(host)).toContain('R$ 500,00');
        expect(host.querySelector('.rate.is-muted')?.textContent?.trim()).toBe(RAZAO);
      });

      it('TESTE PELO NEGATIVO: NÃO é recusa — o cartão do ganho continua inteiro', () => {
        const host = load(null, semTaxa());

        // Nada de "não apurado", que é a frase da recusa do GANHO.
        expect(text(host)).not.toContain('ganho não apurado');
        expect(host.querySelector('.gain-note')).toBeNull();
        expect(host.querySelector('.ui-alert')).toBeNull();
        // O fluxo do mês e a ressalva seguem lá: eles qualificam o valor, que
        // existe.
        expect(text(host)).toContain('Fluxo do mês');
        expect(host.querySelector('app-collapsible-note')).not.toBeNull();
      });

      it('a ressalva deixa de nomear a taxa quando taxa nenhuma saiu', () => {
        const nota = load(null, semTaxa()).querySelector('app-collapsible-note');

        expect(nota?.textContent).toContain('O que este ganho não inclui');
        expect(nota?.textContent).not.toContain('esta taxa');
      });

      it('e o distintivo do herói segue mostrando o valor do mês', () => {
        const badge = load(null, semTaxa()).querySelector('.gain-badge') as HTMLElement;

        expect(text(badge)).toContain('R$ 500,00');
        expect(text(badge)).toContain('julho de 2026');
      });
    });

    /**
     * A CARTEIRA CONTRA O CDI.
     *
     * As frases dos fixtures foram MEDIDAS contra a API real por HTTP em
     * 09/09/2026 — as três recusas e a ressalva. É o que fecha a dívida que a
     * rodada anterior declarou.
     */
    describe('a comparação com o CDI', () => {
      it('sai com o índice ao lado — o denominador é conferível', () => {
        const host = load(null, ganho());
        const bloco = host.querySelector('.benchmark') as HTMLElement;

        expect(text(bloco)).toContain('136,54% do CDI');
        // "137% do CDI" sozinho é um número que ninguém consegue conferir.
        expect(text(bloco)).toContain('1,04%');
      });

      it('a taxa vai pelo `| decimal` — nunca o decimal cru do contrato', () => {
        const bloco = load(null, ganho()).querySelector('.benchmark') as HTMLElement;

        expect(text(bloco)).not.toContain('136.54');
        expect(text(bloco)).not.toContain('1.04');
      });

      it('⚠️ o RECORTE é renderizado como veio, e a tela não escreve o dela', () => {
        // Escrevendo "sobre a carteira toda", a tela afirmaria o recorte antigo
        // no dia em que a API o estreitasse — e o defeito seria MUDO, porque o
        // número segue renderizando igual.
        const host = load(null, ganho());

        expect(text(host)).toContain('a carteira inteira, renda fixa incluída');
      });

      it('a ressalva do benchmark é parágrafo PRÓPRIO, não fundida com a do ganho', () => {
        // Fundidas, não dá para saber qual ressalva é sobre qual número — e o
        // viés do provento é pior na razão do que no valor absoluto.
        const paragrafos = [...load(null, ganho()).querySelectorAll('app-collapsible-note p')].map(
          (p) => p.textContent ?? '',
        );

        expect(paragrafos).toHaveLength(2);
        expect(paragrafos[1]).toContain('data-ex');
        expect(paragrafos[1]).toContain('renda fixa');
      });

      it('passar de 100% é ESTADO NORMAL — bater o CDI não é erro nem alerta', () => {
        const host = load(null, ganho({ benchmark: { ...BENCH, percentOfIndex: '480.77' } }));

        expect(text(host)).toContain('480,77% do CDI');
        expect(host.querySelector('.ui-alert')).toBeNull();
        expect(host.querySelector('.benchmark .is-muted')).toBeNull();
      });

      it('ficar ABAIXO do CDI é resultado, não alerta', () => {
        const host = load(null, ganho({ benchmark: { ...BENCH, percentOfIndex: '-48.08' } }));

        expect(text(host)).toContain('-48,08% do CDI');
        expect(host.querySelector('.ui-alert')).toBeNull();
      });

      it('RECUSADA: mostra a frase da API e nenhum número', () => {
        // Frase real da recusa da fatia dominante, medida em 09/09/2026.
        const RECUSA =
          'R$ 9.500,00 dos R$ 12.500,00 deste mês estão em renda fixa, que é a maior parte do que seria comparado. A parte indexada ao CDI reporta de volta a própria taxa contratada, então a comparação seria em boa medida da carteira consigo mesma — e o resultado pareceria um veredito sem ser um. A rentabilidade em porcentagem, acima, continua valendo.';
        const host = load(
          null,
          ganho({
            benchmark: {
              ...BENCH,
              indexPercent: null,
              percentOfIndex: null,
              refusedBecause: RECUSA,
            },
          }),
        );

        expect(text(host.querySelector('.benchmark') as HTMLElement)).toBe(RECUSA);
        expect(text(host)).not.toContain('do CDI —');
        // A taxa acima continua de pé: o que não saiu foi só o confronto.
        expect(text(host)).toContain('5%');
        expect(host.querySelector('.ui-alert')).toBeNull();
      });

      /**
       * ⚠️ **A RESSALVA NÃO ACOMPANHA UMA RECUSA — e isso saiu de MEDIR A
       * TELA, com a suíte verde.**
       *
       * No mês recusado pela fatia dominante, a recusa e a ressalva nomeavam o
       * MESMO fato com os mesmos dois valores, uma três linhas abaixo da
       * outra: *"R$ 9.500,00 dos R$ 12.500,00 deste mês estão em renda
       * fixa…"* e *"R$ 9.500,00 dos R$ 12.500,00 comparados estão em renda
       * fixa…"*. É a classe que a API já resolve entre `refusedBecause` e
       * `percentRefusedBecause`, um nível abaixo — só que aqui os DOIS textos
       * estão certos, e quem não pode é a tela mostrar os dois juntos.
       */
      it('⚠️ RECUSADA: a ressalva NÃO sai junto — ela repetiria a recusa', () => {
        const host = load(
          null,
          ganho({
            benchmark: {
              ...BENCH,
              indexPercent: null,
              percentOfIndex: null,
              refusedBecause:
                'R$ 9.500,00 dos R$ 12.500,00 deste mês estão em renda fixa, que é a maior parte do que seria comparado.',
            },
          }),
        );
        const paragrafos = [...host.querySelectorAll('app-collapsible-note p')];

        // Só a do ganho: a do benchmark qualificaria um número que não existe.
        expect(paragrafos).toHaveLength(1);
        expect(paragrafos[0].textContent).not.toContain('renda fixa');
        // E os dois valores aparecem UMA vez só na tela inteira.
        expect((text(host).match(/R\$ 9\.500,00/g) ?? []).length).toBe(1);
      });

      it('e o resumo da nota deixa de prometer a comparação', () => {
        const host = load(
          null,
          ganho({
            benchmark: { ...BENCH, indexPercent: null, percentOfIndex: null, refusedBecause: 'x' },
          }),
        );

        expect(host.querySelector('app-collapsible-note')?.textContent).toContain(
          'O que este ganho e esta taxa não incluem',
        );
      });

      it('⚠️ TESTE PELO NEGATIVO: com o ganho recusado NÃO há bloco de comparação', () => {
        // `benchmark` vem `null` inteiro, e é isso que impede a tela de
        // empilhar três explicações dizendo a mesma coisa.
        const host = load(
          null,
          ganho({
            value: null,
            percent: null,
            percentRefusedBecause: null,
            benchmark: null,
            refusedBecause: 'A composição mudou entre os pontos.',
          }),
        );

        expect(host.querySelector('.benchmark')).toBeNull();
        expect(text(host)).not.toContain('do CDI');
      });

      it('⚠️ e com a TAXA recusada também não há — nem vazio', () => {
        const host = load(
          null,
          ganho({ percent: null, percentRefusedBecause: 'Exposição curta.', benchmark: null }),
        );

        expect(host.querySelector('.benchmark')).toBeNull();
        expect(host.querySelector('.scope')).toBeNull();
      });
    });

    it('TESTE PELO NEGATIVO: na RECUSA do ganho a taxa não aparece nem em branco', () => {
      // `percentRefusedBecause` vem nulo ali de propósito; um `.rate`
      // vazio seria a tela dizendo duas vezes o que a API disse uma.
      const host = load(
        null,
        ganho({
          value: null,
          percent: null,
          percentRefusedBecause: null,
          benchmark: null,
          refusedBecause: 'A composição mudou entre os pontos.',
        }),
      );

      expect(host.querySelector('.rate')).toBeNull();
      expect((host.textContent ?? '').match(/A composição mudou/g)?.length).toBe(1);
    });
  });
});

/**
 * O NÚMERO HERÓI PRECISA DIZER DE QUE É FEITO.
 *
 * Antes da cotação, este bloco tinha um parágrafo FIXO dizendo "posições
 * entram pelo custo". Ele passou a mentir no dia em que a cotação existiu —
 * e é por isso que a frase agora vem da API, que a monta conforme a
 * carteira tenha ou não linha a custo.
 */
describe('PatrimonyBlockComponent — composição do total', () => {
  let fixture: ComponentFixture<PatrimonyTotalComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PatrimonyTotalComponent);
  });

  function render(over: Record<string, unknown> = {}): string {
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/dashboard/summary`).flush({
      totalPatrimony: '10000.00',
      patrimonyBasis: 'MARKET',
      patrimonyComposition: {
        pricedPositions: 2,
        positionsAtCost: 1,
        fixedIncome: 'MODEL',
        oldestPriceAsOf: '2026-08-25T20:05:53.000Z',
        // O `answers` REAL, copiado da produção em 02/09/2026. Com um texto
        // inventado, o teste pelo negativo abaixo passaria a vazio.
        answers:
          'Quanto meu patrimônio vale hoje, com 1 posição entrando a CUSTO por falta de cotação, e renda fixa a modelo',
        doesNotAnswer: 'Quanto eu aportei — para isso, a série a custo',
      },
      compositionByClass: [
        { assetClass: 'ACAO', value: '6000.00', percentage: '60.00', valuation: 'MISTA' },
        { assetClass: 'RENDA_FIXA', value: '4000.00', percentage: '40.00', valuation: 'MODEL' },
      ],
      taxLastMonth: null,
      fixedIncomeCoverageWarning: null,
      generatedAt: '2026-08-27T12:00:00.000Z',
      ...over,
    });
    fixture.detectChanges();
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/ /g, ' ');
  }

  /**
   * O CARIMBO, e não o texto da página.
   *
   * Medido: asserção sobre o texto inteiro passava com o carimbo FIXO em
   * "a custo", porque "a mercado" também aparece na legenda das classes.
   * O carimbo é um elemento; é nele que a asserção tem que bater.
   */
  function stamp(): string {
    const el = (fixture.nativeElement as HTMLElement).querySelector('.ui-stamp.label');
    return (el?.textContent ?? '').replace(/ /g, ' ').trim();
  }

  it('o carimbo sai do basis da API, não de texto fixo', () => {
    render();

    expect(stamp()).toBe('Patrimônio · a mercado');
  });

  it('TESTE PELO NEGATIVO: com basis COST o mesmo carimbo diz "a custo"', () => {
    // Com o carimbo fixo, este e o anterior não podem passar juntos.
    render({ patrimonyBasis: 'COST' });

    expect(stamp()).toBe('Patrimônio · a custo');
  });

  it('renderiza as frases da API, não uma versão reescrita aqui', () => {
    const text = render();

    expect(text).toContain('com 1 posição entrando a CUSTO por falta de cotação');
    expect(text).toContain('Quanto eu aportei — para isso, a série a custo');
  });

  /**
   * O QUE A TELA ACRESCENTA AO `answers`, E SÓ ISSO.
   *
   * A lista tinha três itens e dois deles repetiam o que a frase da API já
   * dizia. Medido na produção em 02/09/2026, o `answers` real é:
   *
   *   "Quanto meu patrimônio vale hoje, com 1 posição entrando a CUSTO por
   *    falta de cotação, e renda fixa a modelo"
   *
   * Ele cobre a posição a custo e a renda fixa a modelo. NÃO cobre quantas
   * entraram a preço nem — o que mais importa — a IDADE da cotação mais velha,
   * que é o que qualifica o total. Sobra uma linha, e é essa.
   */
  it('acrescenta ao answers o que ele não diz: quantas a preço e a idade da cotação', () => {
    const text = render();

    // Plural resolvido, e decimal com VÍRGULA: as duas correções da varredura
    // de 08/09/2026, no mesmo card em que "R$ 10.000,00" já usava vírgula.
    expect(text).toContain('2 posições a preço de mercado');
    expect(text).not.toContain('(ões)');
    expect(text).toContain('cotação mais antiga');
  });

  /**
   * TESTE PELO NEGATIVO: a tela não repete o que a API já disse.
   *
   * O fixture usa o `answers` REAL justamente para isto ter sentido — com um
   * texto inventado que não mencionasse "a custo", a asserção passaria sem
   * provar nada.
   */
  it('NÃO repete o que o answers já diz — a frase da API cobre, a lista não duplica', () => {
    const text = render();
    const daApi = text.indexOf('com 1 posição entrando a CUSTO');

    expect(daApi).toBeGreaterThan(-1);
    // "a custo, por falta de cotação" era a segunda linha da lista antiga.
    expect(text).not.toContain('posição(ões) a custo');
    expect(text).not.toContain('Renda fixa pelo valor de hoje');
  });

  it('a idade do total usa a cotação MAIS VELHA, que é a que a API manda', () => {
    // A mais nova diria que o número é fresco quando metade dele não é.
    const text = render();

    expect(text).toContain('cotação mais antiga');
    expect(text).toContain('25/08');
  });

  it('TESTE PELO NEGATIVO: sem linha a custo, a contagem some da tela', () => {
    const text = render({
      patrimonyComposition: {
        pricedPositions: 3,
        positionsAtCost: 0,
        fixedIncome: 'MODEL',
        oldestPriceAsOf: '2026-08-27T20:05:53.000Z',
        answers: 'Quanto meu patrimônio vale hoje',
        doesNotAnswer: 'Quanto eu aportei',
      },
    });

    expect(text).not.toContain('a custo, por falta de cotação');
  });

  /**
   * OS QUATRO VALORES CONTINUAM DISTINTOS — MISTA inclusive.
   *
   * Tratar valuation como booleano perderia justamente MISTA, que é a classe
   * com papel cotado E papel sem cotação. O que mudou foi ONDE isso aparece:
   * era um rótulo repetido em cada linha da composição, e virou uma linha só
   * que ENUMERA as bases presentes.
   *
   * ⚠️ Os rótulos desta linha não têm vírgula interna, e é medição de tela:
   * com os longos, ela saía "a mercado, a custo, sem cotação e a modelo, com
   * os juros contratados" — o leitor conta cinco bases onde há três.
   */
  it('os QUATRO valores de valuation viram rótulo — MISTA inclusive', () => {
    const text = render();

    expect(text).toContain('parte a mercado e parte a custo');
    expect(text).toContain('a modelo');
    // e o separador não aparece DENTRO de nenhum item
    expect(text).not.toContain('a custo, sem cotação');
  });

  it('TESTE PELO NEGATIVO: classe toda cotada não recebe rótulo de MISTA', () => {
    const text = render({
      compositionByClass: [
        { assetClass: 'ACAO', value: '6000.00', percentage: '100.00', valuation: 'MARKET' },
      ],
    });

    expect(text).toContain('a mercado');
    expect(text).not.toContain('parte a mercado, parte a custo');
  });

  /**
   * A COR DA CLASSE VEM DO TOKEN, e este teste existe porque ela não vinha.
   *
   * O mapa trazia hex literais da paleta de DUAS rodadas atrás
   * (`#047857` etc.), congelados num `.ts` — fora do alcance das varreduras de
   * `.scss` e sem trocar com o tema: a barra pintava cores claras no escuro.
   * Achado em 02/09/2026 ao aquecer a paleta categórica.
   */
  it('a barra pinta as classes com o TOKEN, nunca com hex literal', () => {
    render();
    const raiz = fixture.nativeElement as HTMLElement;
    const faixas = [...raiz.querySelectorAll<HTMLElement>('.bar span')];

    expect(faixas.length).toBeGreaterThan(0);
    for (const faixa of faixas) {
      expect(faixa.style.background).toMatch(/^var\(--class-/);
    }
  });
});

/**
 * O HERÓI NÃO PODE FICAR NO NÚMERO ANTERIOR DEPOIS DE UMA ESCRITA.
 *
 * Medido na produção em 30/08/2026: registrar a primeira compra navega de
 * volta para `/investimentos`, o componente é reaproveitado, e o bloco
 * continuava dizendo "PATRIMÔNIO · A MERCADO — R$ 0,00 — Nada registrado
 * ainda" logo acima de uma tabela listando R$ 4.355,00. Só um F5 corrigia. O
 * mesmo acontecia ao cadastrar um CDB.
 *
 * A causa é a mesma que o `CacheRegistry` já resolveu para as listas de raiz:
 * quem escreve não é quem exibe. A diferença é que este estado mora num
 * componente, e por isso ninguém o havia registrado.
 */
describe('PatrimonyTotalComponent · recarga depois de escrever', () => {
  let fixture: ComponentFixture<PatrimonyTotalComponent>;
  let http: HttpTestingController;
  let caches: CacheRegistry;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    caches = TestBed.inject(CacheRegistry);
    fixture = TestBed.createComponent(PatrimonyTotalComponent);
  });

  function summary(total: string) {
    return {
      totalPatrimony: total,
      patrimonyBasis: 'MARKET',
      patrimonyComposition: {
        pricedPositions: 1,
        positionsAtCost: 0,
        fixedIncome: 'MODEL',
        oldestPriceAsOf: null,
        answers: 'Quanto meu patrimônio vale hoje',
        doesNotAnswer: 'Quanto eu aportei',
      },
      compositionByClass: [],
      taxLastMonth: null,
      fixedIncomeCoverageWarning: null,
      generatedAt: '2026-08-30T12:00:00.000Z',
    };
  }

  const texto = () =>
    ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

  function primeiraCarga(total = '0.00'): void {
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/dashboard/summary`).flush(summary(total));
    fixture.detectChanges();
  }

  it('busca de novo e mostra o total novo depois de uma escrita', () => {
    primeiraCarga('0.00');
    expect(texto()).toContain('R$ 0,00');

    // É o que o `refreshOnWriteInterceptor` dispara em toda escrita
    // bem-sucedida — aqui chamado direto, que é o contrato entre os dois.
    caches.invalidateAll();
    http.expectOne(`${environment.apiUrl}/dashboard/summary`).flush(summary('4355.00'));
    fixture.detectChanges();

    expect(texto()).toContain('R$ 4.355,00');
    expect(texto()).not.toContain('R$ 0,00');
  });

  /**
   * O componente é o PRIMEIRO cache registrado por algo que morre. Sem sair do
   * registro, cada visita a Investimentos deixaria mais um bloco morto, e toda
   * escrita feita em qualquer outra tela dispararia uma requisição por visita
   * anterior — para atualizar uma tela que não existe mais.
   */
  it('TESTE PELO NEGATIVO: destruído, não busca mais nada', () => {
    primeiraCarga();
    fixture.destroy();

    caches.invalidateAll();

    http.expectNone(`${environment.apiUrl}/dashboard/summary`);
  });

  /**
   * A recarga é SILENCIOSA: `load()` limpa `data` e volta ao esqueleto, o que
   * trocaria um número velho por um vazio piscando a cada escrita. O valor
   * anterior fica até o novo chegar.
   */
  it('TESTE PELO NEGATIVO: a recarga não apaga o número enquanto busca', () => {
    primeiraCarga('4355.00');

    caches.invalidateAll();
    fixture.detectChanges();

    // Requisição no ar, número anterior ainda na tela — sem esqueleto.
    expect(texto()).toContain('R$ 4.355,00');
    expect(texto()).not.toContain('Carregando');

    http.expectOne(`${environment.apiUrl}/dashboard/summary`).flush(summary('14355.00'));
    fixture.detectChanges();
    expect(texto()).toContain('R$ 14.355,00');
  });

  /**
   * Erro na recarga não pode apagar um número que foi lido de verdade: ele
   * continua sendo o último estado conhecido, e some sozinho na navegação.
   */
  it('TESTE PELO NEGATIVO: falha na recarga não derruba o total que está na tela', () => {
    primeiraCarga('4355.00');

    caches.invalidateAll();
    http
      .expectOne(`${environment.apiUrl}/dashboard/summary`)
      .flush({ message: 'caiu' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(texto()).toContain('R$ 4.355,00');
  });
});
