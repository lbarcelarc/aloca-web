import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { PositionsComponent } from './positions.component';
import { Position } from '../../../core/models/portfolio.models';
import { figurasSemIdioma, figurasSobrescritas } from '../../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../../shared/testing/card-guard';

/**
 * `marketValue: null` NÃO É ZERO e a linha NÃO SOME.
 *
 * A posição é fato do ledger: existe porque houve compra. Zerá-la faria o
 * patrimônio encolher sem nada ter sido vendido; sumir com ela esconderia
 * patrimônio. Os testes leem o DOM — campo no modelo não prova que a tela
 * mostra.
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

const SEM_COTACAO = position({
  asset: { id: 3, ticker: 'ZZZZ99', name: 'Papel obscuro', class: 'ACAO', currency: 'BRL' },
  totalCost: '500.00',
  marketValue: null,
  marketPrice: null,
  priceAsOf: null,
  valuation: 'COST',
  valuationReason:
    'Sem cotação para este ticker: o provedor não respondeu ou não conhece o papel. ' +
    'O valor exibido é o CUSTO DE AQUISIÇÃO, não o de mercado.',
} as Partial<Position>);

describe('PositionsComponent — cotação de mercado', () => {
  let fixture: ComponentFixture<PositionsComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(PositionsComponent);
    http = TestBed.inject(HttpTestingController);
  });

  function render(positions: Position[]): string {
    fixture.detectChanges();
    for (const request of http.match(() => true)) {
      request.flush(request.request.url.includes('/portfolio/positions') ? positions : []);
    }
    fixture.detectChanges();
    // A GUARDA DO POSTO, em toda renderização deste arquivo: dinheiro fora
    // de slot de figura, e corpo do posto decidido por regra de componente.
    expect(figurasSemIdioma(fixture.nativeElement as HTMLElement)).toEqual([]);
    expect(figurasSobrescritas(fixture.nativeElement as HTMLElement)).toEqual([]);
    expect(superficiesForaDoCartao(fixture.nativeElement as HTMLElement)).toEqual([]);
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/ /g, ' ');
  }

  /**
   * A CÉLULA da linha, não o texto da página.
   *
   * Medido: asserção sobre o texto inteiro PASSAVA mesmo com a marca
   * removida da linha, porque a frase "sem cotação" também aparece no
   * aviso do rodapé. Teste que casa com outro elemento passa pelo motivo
   * errado — e este existe justamente para provar o que a LINHA mostra.
   */
  function marketCell(index = 0): HTMLElement {
    const cells = (fixture.nativeElement as HTMLElement).querySelectorAll('td.market');
    return cells[index] as HTMLElement;
  }

  it('com cotação: mostra o valor a mercado e a data do PREGÃO', () => {
    const text = render([position()]);

    expect(text).toContain('4.270,00');
    // A data do pregão, não "atualizado agora": numa segunda de manhã o
    // preço é de sexta, e é isso que diz o quão velho o número é.
    expect(text).toContain('27/08');
    expect(text).not.toContain('atualizado agora');
  });

  it('SEM cotação: a linha continua, mostrando o custo — e nunca zero', () => {
    const text = render([SEM_COTACAO]);

    expect(text).toContain('ZZZZ99'); // a linha não sumiu
    expect(text).toContain('500,00'); // o custo está lá

    // A marca é da CÉLULA daquela linha. Procurar "sem cotação" no texto
    // da página casaria com o aviso do rodapé e passaria com a marca
    // removida — medido.
    const cell = marketCell();
    expect(cell.querySelector('.no-quote')).not.toBeNull();
    // E o valor a mercado não virou número nenhum ali.
    expect(cell.textContent).not.toMatch(/R\$|\d,\d{2}/);
  });

  it('a explicação é a FRASE DA API, não texto inventado aqui', () => {
    // Se a tela escrevesse a razão, ela divergiria no dia em que a API
    // distinguir "provedor fora do ar" de "papel desconhecido".
    const text = render([SEM_COTACAO]);

    expect(text).toContain('o provedor não respondeu ou não conhece o papel');
  });

  it('conta QUANTAS linhas estão a custo, e não só que existe alguma', () => {
    const text = render([position(), SEM_COTACAO]);

    // Plural resolvido, não "(ões)": o número está na mesma linha.
    expect(text).toContain('1 posição sem cotação');
    expect(text).not.toContain('(ões)');
  });

  it('TESTE PELO NEGATIVO: com tudo cotado, a marca não aparece em linha nenhuma', () => {
    render([position()]);

    expect(marketCell().querySelector('.no-quote')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.ui-alert.warning')).toBeNull();
  });
});
