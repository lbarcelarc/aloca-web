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

  function load(fixedIncomeCoverageWarning: string | null): HTMLElement {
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
    expect(figura.querySelector('.ui-money-val')?.textContent).toBe('19.163,46');
  });

  it('não inventa aviso quando não há nada a avisar', () => {
    const element = load(null);

    expect(text(element)).toContain('R$ 19.163,46');
    expect(element.querySelector('.coverage')).toBeNull();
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
        answers: 'Quanto meu patrimônio vale hoje, com 1 posição(ões) entrando a CUSTO',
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

    expect(text).toContain('com 1 posição(ões) entrando a CUSTO');
    expect(text).toContain('Quanto eu aportei — para isso, a série a custo');
  });

  it('mostra quantas posições entraram de cada jeito', () => {
    const text = render();

    expect(text).toContain('2 posição(ões) a preço de mercado');
    expect(text).toContain('1 posição(ões) a custo');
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

  it('os QUATRO valores de valuation viram rótulo — MISTA inclusive', () => {
    // Tratar como booleano perderia justamente MISTA, que é a classe com
    // papel cotado E papel sem cotação.
    const text = render();

    expect(text).toContain('parte a mercado, parte a custo');
    expect(text).toContain('a modelo, com os juros contratados');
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
