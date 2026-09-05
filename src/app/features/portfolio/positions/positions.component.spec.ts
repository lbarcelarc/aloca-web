import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { PositionsComponent } from './positions.component';
import { Position } from '../../../core/models/portfolio.models';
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
    ...over,
  } as Position;
}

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
    it('TESTE PELO NEGATIVO: nenhuma linha exibe porcentagem', () => {
      const host = render();
      const linhas = [...host.querySelectorAll('.positions-list .row')];

      expect(linhas.length).toBe(2);
      for (const linha of linhas) {
        expect(linha.textContent ?? '').not.toContain('%');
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

      expect(texto(render([position(), semCotacao]))).toContain('1 posição(ões) sem cotação');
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
