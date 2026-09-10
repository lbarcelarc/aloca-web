import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { PositionsComponent } from './positions.component';
import { Position, YieldOnCost } from '../../../core/models/portfolio.models';
import { figurasSemIdioma, figurasSobrescritas } from '../../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../../shared/testing/card-guard';
import { assertIconesDecorativos } from '../../../shared/testing/icon-guard';

/**
 * A CASCA DO CARTÃO DE POSIÇÕES — o que a tela mostra e o que ela recusa.
 *
 * Este arquivo nasceu depois dos irmãos (`positions-market`, `positions-hint`)
 * e cobre o que eles não cobriam: a alternância lista/tabela, os controles do
 * rodapé e a recusa da variação percentual. Enquanto ele não existia, as
 * guardas de cartão, figura e ícone rodavam sobre este componente apenas nos
 * dois recortes daqueles arquivos.
 *
 * ⚠️ TODA ASSERÇÃO LÊ O DOM RENDERIZADO. Método existir não prova que a tela
 * usa, e signal existir não prova que a tela mostra — é a regra da casa, e ela
 * nasceu de um bloco de template que não chegou ao arquivo com build verde e
 * três dos quatro testes passando.
 */
function position(over: Partial<Position> = {}): Position {
  return {
    quantity: '100.00000000',
    avgPrice: '30.09900000',
    totalCost: '3009.90',
    asset: { id: 1, ticker: 'PETR4', name: 'Petrobras', class: 'ACAO', currency: 'BRL' },
    custodian: { id: 2, name: 'XP' },
    marketValue: '4270.00',
    marketPrice: '42.70000000',
    priceAsOf: '2026-08-27T20:05:53.000Z',
    valuation: 'MARKET',
    valuationReason: null,
    yieldOnCost: YIELD,
    ...over,
  } as Position;
}

/**
 * ⚠️ **AS FRASES SÃO AS MEDIDAS CONTRA A API REAL**, por HTTP contra Postgres
 * em 09/09/2026 — não plausíveis, reais. Texto inventado deixa passar quebra
 * de layout que só o de verdade produz, e foi assim que os dois últimos
 * defeitos desta série chegaram à tela.
 */
const YIELD: YieldOnCost = {
  windowLabel: 'os últimos 12 meses fechados, de setembro de 2025 a agosto de 2026',
  receivedTotal: '240.00',
  percent: '4.80',
  refusedBecause: null,
  doesNotAnswer:
    'R$ 80,00 dos R$ 240,00 vieram de JCP, e o valor guardado é o líquido — os 15% retidos na fonte ficam de fora, então esta parte puxa o número para baixo. E só entra o que você lançou: provento não registrado faz este número sair menor do que foi.',
};

/** A recusa por IDADE, medida contra a API real. */
const RECUSA_IDADE =
  'Esta posição existe desde julho de 2026, e a janela cobre doze meses. Uma taxa apurada sobre parte do período não é comparável com a de um ano inteiro — ela sairia menor só por isso. O valor recebido, acima, continua valendo.';

/** A recusa pela BASE DE CUSTO, medida contra a API real. */
const RECUSA_BASE =
  'A posição custava R$ 5.000,00 no início da janela e custa R$ 11.000,00 agora. Os proventos foram pagos sobre a posição de então, e dividi-los pelo custo de hoje daria uma taxa sobre duas posições diferentes. O valor recebido, acima, continua valendo.';

/** Uma segunda linha, para a alternância não ser exercitada sobre uma só. */
const SEGUNDA = position({
  asset: { id: 7, ticker: 'ITSA4', name: 'Itaúsa', class: 'ACAO', currency: 'BRL' },
  totalCost: '11808.00',
  marketValue: '16740.00',
} as Partial<Position>);

describe('PositionsComponent', () => {
  let fixture: ComponentFixture<PositionsComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(PositionsComponent);
    http = TestBed.inject(HttpTestingController);
  });

  function render(positions: Position[] = [position(), SEGUNDA]): HTMLElement {
    fixture.detectChanges();
    for (const request of http.match(() => true)) {
      request.flush(request.request.url.includes('/portfolio/positions') ? positions : []);
    }
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    // As guardas rodam em TODA renderização deste arquivo — é o que faz o
    // componente ficar coberto por elas, e não só os dois recortes dos irmãos.
    expect(figurasSemIdioma(host)).toEqual([]);
    expect(figurasSobrescritas(host)).toEqual([]);
    expect(superficiesForaDoCartao(host)).toEqual([]);
    assertIconesDecorativos(host);
    return host;
  }

  const texto = (host: HTMLElement) => (host.textContent ?? '').replace(/ /g, ' ');
  const lista = (host: HTMLElement) => host.querySelector('.positions-list');
  const tabela = (host: HTMLElement) => host.querySelector('.positions-table-wrap');
  const oculto = (el: Element | null) => !!el?.classList.contains('is-collapsed');

  describe('a variação percentual por posição', () => {
    /**
     * ⚠️ RECUSA COM NOME PRÓPRIO, e por isso o teste é pelo NEGATIVO.
     *
     * O protótipo mostra "+9,2%" ao lado do valor de cada linha, e alguém
     * portando a tabela vai encontrar a coluna vazia e supor esquecimento —
     * foi o que aconteceu uma vez. A razão é a mesma que recusou o "+1,9%" ao
     * lado do patrimônio total:
     *
     *   1. provento não é modelado como saída, então `valor / custo − 1` sai
     *      menor exatamente pelo dividendo — quase toda linha, no Brasil;
     *   2. a porcentagem esconde o viés pior que o valor absoluto: "R$ 927,90"
     *      se compara com os proventos recebidos, "+8,4%" não se compara com
     *      nada;
     *   3. o denominador não é um só — a posição pode ter entrado a preço num
     *      mês e a custo em outro.
     *
     * E, a implementação que existiu, quebrava duas regras de topo do projeto:
     * `Number(position.totalCost)` converte dinheiro para `number`, e a razão
     * é cálculo financeiro, que é responsabilidade exclusiva da API.
     */
    /**
     * ⚠️ **A ASSERÇÃO MUDOU DE ALVO EM 09/09/2026, e a mudança é para MAIS
     * preciso — não para mais frouxo.**
     *
     * Ela dizia "nenhum `%` na linha", que era um bom proxy enquanto
     * porcentagem nenhuma era legítima nesta tela. O yield on cost tornou uma
     * legítima, e o proxy passou a acusar o número certo.
     *
     * O que a recusa protege é uma porcentagem **ao lado do VALOR**, que lê
     * como rentabilidade. Então o alvo passa a ser o slot: `.val` — o mesmo
     * que o template já guarda com comentário próprio. É isenção ESTRUTURAL
     * (um lugar verificável), não nominal: mover o yield para dentro do
     * `.val` volta a derrubar, e o mutante prova.
     */
    it('TESTE PELO NEGATIVO: nenhuma linha exibe porcentagem AO LADO DO VALOR', () => {
      const host = render();
      const linhas = [...host.querySelectorAll('.positions-list .row')];

      expect(linhas.length).toBe(2);
      for (const linha of linhas) {
        expect(linha.querySelector('.val')?.textContent ?? '').not.toContain('%');
        // E o vocabulário do retorno não aparece em lugar nenhum da linha.
        expect(linha.textContent ?? '').not.toMatch(/variação|rendeu|valorização|rentabilidade/i);
      }
    });

    /**
     * A mesma recusa na TABELA analítica, que é o outro lugar onde a coluna
     * do protótipo apareceria. Mirar só na lista deixaria metade descoberta.
     */
    it('TESTE PELO NEGATIVO: a tabela analítica também não traz porcentagem', () => {
      const host = render();
      const cabecalhos = [...host.querySelectorAll('.positions-table-wrap thead th')].map((th) =>
        (th.textContent ?? '').trim(),
      );

      expect(cabecalhos).not.toContain('Variação');
      expect(cabecalhos).not.toContain('Rentabilidade');
      expect(texto(host)).not.toMatch(/[+−-]\s?\d+[.,]\d+%/);
    });

    /**
     * O QUE ENTRA NO LUGAR, e é o que dá para afirmar sem calcular: a DATA da
     * cotação usada. Sem esta asserção, apagar a coluna inteira passaria nos
     * dois testes pelo negativo acima — eles provam o que não há, não o que há.
     */
    it('a linha a mercado mostra a idade da cotação, que é o que dá para afirmar', () => {
      const host = render([position()]);
      const situacao = host.querySelector('.positions-list .row .sit');

      expect(situacao).not.toBeNull();
      expect((situacao!.textContent ?? '').trim()).not.toBe('');
      expect(situacao!.textContent ?? '').not.toContain('%');
    });
  });

  describe('a alternância lista ⇄ tabela', () => {
    it('abre na lista resumida, com a tabela recolhida', () => {
      const host = render();

      expect(oculto(lista(host))).toBe(false);
      expect(oculto(tabela(host))).toBe(true);
      expect(host.querySelector('.view-toggle')?.textContent?.trim()).toBe('Ver tabela completa');
    });

    /**
     * ⚠️ A ALTERNÂNCIA É EXCLUSIVA, e ANTES NÃO ERA.
     *
     * Só a tabela tinha `is-collapsed`, e uma regra de largura forçava
     * `.positions-list { display: block }` — o comentário dela dizia "a
     * alternância via botão define o que exibir" e o efeito era o oposto.
     * Medido na tela: com a tabela aberta, os papéis apareciam DUAS vezes,
     * enquanto o botão dizia "Ver lista resumida" como se já se estivesse
     * nela. Rótulo que promete troca e entrega soma é pior que rótulo nenhum.
     */
    it('na tabela, a lista resumida SOME — as duas nunca aparecem juntas', () => {
      const host = render();
      (host.querySelector('.view-toggle') as HTMLButtonElement).click();
      fixture.detectChanges();

      expect(oculto(tabela(host))).toBe(false);
      expect(oculto(lista(host))).toBe(true);
      expect(host.querySelector('.view-toggle')?.textContent?.trim()).toBe('Ver lista resumida');
    });

    it('o botão volta, e a lista volta com ele', () => {
      const host = render();
      const botao = () => host.querySelector('.view-toggle') as HTMLButtonElement;

      botao().click();
      fixture.detectChanges();
      botao().click();
      fixture.detectChanges();

      expect(oculto(lista(host))).toBe(false);
      expect(oculto(tabela(host))).toBe(true);
    });

    /**
     * O TICKER continua sendo o caminho para o ledger nas DUAS visões — é por
     * ele que se chega a Operações, e a alternância não pode custar o atalho.
     */
    it('as duas visões levam ao ledger pelo ticker', () => {
      const host = render([position()]);
      const naLista = host.querySelector('.positions-list a.item-inner');
      const naTabela = host.querySelector('.positions-table-wrap a.ticker');

      expect(naLista?.getAttribute('href')).toContain('/investimentos/operacoes');
      expect(naTabela?.getAttribute('href')).toContain('/investimentos/operacoes');
    });
  });

  describe('os controles do rodapé', () => {
    /**
     * O rodapé é um `card-body` como os outros: sem `@include head.corpos` ele
     * nascia com `padding: 0` e o conteúdo encostava nas quatro bordas do
     * cartão — "ver detalhes" saía cortado pela borda direita. O estilo não é
     * verificável no jsdom, mas a ESTRUTURA é, e é ela que o mixin depende.
     */
    it('o rodapé é um corpo do cartão, não um bloco solto', () => {
      const host = render();
      const rodape = host.querySelector('.positions-footer');

      expect(rodape).not.toBeNull();
      expect(rodape!.classList.contains('card-body')).toBe(true);
    });

    it('marcar "posições zeradas" refaz a busca pedindo as zeradas', () => {
      const host = render();
      const caixa = host.querySelector('.inline input[type=checkbox]') as HTMLInputElement;

      caixa.click();
      fixture.detectChanges();

      const refeita = http.expectOne((r) => r.url.includes('/portfolio/positions'));
      expect(refeita.request.params.get('includeZero')).toBe('true');
      refeita.flush([]);
    });

    /**
     * A ressalva das linhas sem cotação conta QUANTAS são. Ela existe porque
     * "Valor hoje" passa a mostrar o custo nessas linhas, e um total que
     * mistura as duas coisas sem dizer é número mentindo com cara de exato.
     */
    it('conta as linhas que caíram no custo, e some quando não há nenhuma', () => {
      const semCotacao = position({
        asset: { id: 9, ticker: 'ZZZZ99', name: 'Obscuro', class: 'ACAO', currency: 'BRL' },
        marketValue: null,
        marketPrice: null,
        priceAsOf: null,
        valuation: 'COST',
        valuationReason: 'O provedor não conhece este papel.',
      } as Partial<Position>);

      expect(texto(render([position(), semCotacao]))).toContain('1 posição sem cotação');
    });

    it('TESTE PELO NEGATIVO: com tudo cotado, a ressalva não aparece', () => {
      expect(texto(render([position(), SEGUNDA]))).not.toContain('sem cotação');
    });
  });

  describe('o estado vazio', () => {
    /**
     * Sem cadastro de apoio, o vazio manda CADASTRAR — oferecer o formulário
     * de operação levaria a um 400 que a tela já sabia evitar.
     */
    it('sem ativo nem corretora, o vazio pede o cadastro antes da operação', () => {
      const host = render([]);
      const conteudo = texto(host);

      expect(conteudo).toContain('Nenhuma posição ainda');
      expect(conteudo).toContain('cadastre');
      expect(host.querySelector('.positions-list')).toBeNull();
    });
  });
});

/**
 * YIELD ON COST — quanto a posição PAGOU sobre o que custou.
 *
 * ⚠️ **ISTO NÃO É A VARIAÇÃO POR POSIÇÃO, QUE CONTINUA RECUSADA**, e a
 * distinção tem entrada própria no CLAUDE.md com a tabela dos quatro eixos.
 * O risco desta tela é de LEITURA: uma porcentagem numa fileira de colunas de
 * dinheiro lê como rentabilidade. As três defesas estão testadas abaixo.
 */
describe('PositionsComponent — yield on cost', () => {
  let fixture: ComponentFixture<PositionsComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(PositionsComponent);
    http = TestBed.inject(HttpTestingController);
  });

  function desenha(positions: Position[]): HTMLElement {
    fixture.detectChanges();
    for (const request of http.match(() => true)) {
      request.flush(request.request.url.includes('/portfolio/positions') ? positions : []);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const texto = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();

  it('o recebido e a taxa saem na linha, formatados em pt-BR', () => {
    const el = desenha([position()]);
    const yoc = el.querySelector('td .yoc');

    expect(texto(yoc)).toContain('R$ 240,00');
    expect(texto(yoc)).toContain('4,8% do custo');
    // Nunca o decimal cru do contrato.
    expect(texto(yoc)).not.toContain('4.80');
  });

  /**
   * ⚠️ **DEFESA 1 — DISTÂNCIA.** O número mora na coluna do CUSTO, que é o
   * denominador dele. Numa coluna própria à direita, ou colado em "Valor
   * hoje", ele leria como rentabilidade.
   */
  it('⚠️ mora na coluna do CUSTO, nunca na de "Valor hoje"', () => {
    const el = desenha([position()]);
    const celulas = [...el.querySelectorAll('tbody tr:first-child td')];
    const cabecalhos = [...el.querySelectorAll('thead th')].map((th) => texto(th));

    const indiceDoYoc = celulas.findIndex((td) => td.querySelector('.yoc'));
    expect(cabecalhos[indiceDoYoc]).toBe('Custo total');
    // E a coluna de mercado continua sem ele.
    expect(el.querySelector('td.market .yoc')).toBeNull();
  });

  /**
   * ⚠️ **DEFESA 2 — RÓTULO.** "do custo" nomeia o denominador dentro da
   * própria frase, e o verbo é "recebeu". "rendeu", "variação" ou um "%" nu
   * fariam dele um retorno.
   */
  it('⚠️ o rótulo nomeia o denominador e NÃO diz "rendeu"', () => {
    const yoc = texto(desenha([position()]).querySelector('td .yoc'));

    expect(yoc).toContain('recebeu');
    expect(yoc).toContain('do custo');
    expect(yoc).not.toMatch(/rendeu|variação|valorização|rentabilidade/i);
  });

  /**
   * ⚠️ **DEFESA 3 — SEM SINAL E SEM COR.** `app-signed-value` faria dele um
   * resultado, e a cor semântica marcaria positivo/negativo num número que
   * não é nem um nem outro.
   */
  it('⚠️ TESTE PELO NEGATIVO: sem sinal, sem cor semântica, sem alerta', () => {
    const el = desenha([position()]);
    const celula = el.querySelector('td .yoc')!.closest('td')!;

    expect(celula.querySelector('app-signed-value')).toBeNull();
    expect(celula.querySelector('.ui-signed')).toBeNull();
    expect(texto(celula)).not.toMatch(/[+−]\s*4,8/);
  });

  it('⚠️ SEM provento lançado a linha não escreve nada — nunca 0%', () => {
    // Zero seria uma afirmação sobre o papel, e falsa: o app não sabe se a
    // empresa não pagou ou se a pessoa não lançou.
    const el = desenha([position({ yieldOnCost: null } as Partial<Position>)]);

    expect(el.querySelector('td .yoc')).toBeNull();
    expect(texto(el)).not.toContain('0% do custo');
    expect(el.querySelector('.yoc-caveats')).toBeNull();
  });

  it('RECUSADA: o recebido continua, a taxa some, e a razão vai para o rodapé', () => {
    const el = desenha([
      position({
        yieldOnCost: { ...YIELD, percent: null, refusedBecause: RECUSA_IDADE },
      } as Partial<Position>),
    ]);

    expect(texto(el.querySelector('td .yoc'))).toContain('R$ 240,00');
    expect(texto(el.querySelector('td .yoc'))).not.toContain('do custo');
    // A frase de duzentas letras não desce para a linha.
    expect(texto(el.querySelector('tbody'))).not.toContain('existe desde julho');
    expect(texto(el.querySelector('.yoc-caveats'))).toContain('existe desde julho');
  });

  it('duas posições recusadas pela MESMA razão dão UMA linha no rodapé', () => {
    const recusada = { ...YIELD, percent: null, refusedBecause: RECUSA_IDADE };
    const el = desenha([
      position({ yieldOnCost: recusada } as Partial<Position>),
      position({ asset: SEGUNDA.asset, yieldOnCost: recusada } as Partial<Position>),
    ]);

    expect(el.querySelectorAll('.yoc-caveats li')).toHaveLength(1);
  });

  it('⚠️ a ressalva só entra quando há TAXA — senão repetiria a recusa', () => {
    // Medido na rodada do CDI: com a recusa da base de custo, a ressalva e a
    // recusa nomeiam os mesmos valores.
    const el = desenha([
      position({
        yieldOnCost: { ...YIELD, percent: null, refusedBecause: RECUSA_BASE },
      } as Partial<Position>),
    ]);
    const itens = [...el.querySelectorAll('.yoc-caveats li')].map((li) => texto(li));

    expect(itens).toHaveLength(1);
    expect(itens[0]).toContain('custava R$ 5.000,00');
    expect(itens[0]).not.toContain('JCP');
  });

  it('⚠️ a JANELA vem da API e sai UMA vez, não por linha', () => {
    const el = desenha([position(), position({ asset: SEGUNDA.asset } as Partial<Position>)]);
    const pagina = texto(el);

    expect(pagina).toContain('de setembro de 2025 a agosto de 2026');
    expect((pagina.match(/setembro de 2025/g) ?? []).length).toBe(1);
  });

  it('o rodapé muda de título quando taxa nenhuma saiu', () => {
    const el = desenha([
      position({
        yieldOnCost: { ...YIELD, percent: null, refusedBecause: RECUSA_IDADE },
      } as Partial<Position>),
    ]);

    expect(texto(el.querySelector('.yoc-caveats'))).toContain('Por que não há taxa sobre o custo');
  });

  it('a taxa PASSA de 100 e não é travada', () => {
    const el = desenha([
      position({ yieldOnCost: { ...YIELD, percent: '150.00' } } as Partial<Position>),
    ]);

    expect(texto(el.querySelector('td .yoc'))).toContain('150% do custo');
  });
});
