import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { PositionsComponent } from './positions.component';
import { Position } from '../../../core/models/portfolio.models';

/**
 * A SUSPEITA DE EVENTO CORPORATIVO É UMA PERGUNTA.
 *
 * A mesma razão sai de um desdobramento não lançado e de uma queda de
 * verdade, e o número não distingue os dois. Por isso a tela renderiza a
 * frase da API como veio — e por isso ela não pode ganhar marca de erro nem
 * de divergência medida.
 *
 * `null` é o caso NORMAL: a maioria das linhas não tem hint, e a tela não
 * pode reservar espaço nem dizer "sem suspeitas".
 */
const PERGUNTA =
  'O preço médio está 2.00x a cotação de hoje. Isso é compatível com um desdobramento 1:2 ' +
  'que não tenha sido importado — a importação da B3 não traz evento corporativo, e ele ' +
  'precisa ser lançado à mão. Também pode ser apenas queda do papel: os dois casos dão o ' +
  'mesmo número. Confira o histórico do ativo antes de mexer na posição.';

function position(over: Partial<Position> = {}): Position {
  return {
    quantity: '100.00000000',
    avgPrice: '20.00000000',
    totalCost: '2000.00',
    asset: { id: 1, ticker: 'PETR4', name: 'Petrobras', class: 'ACAO', currency: 'BRL' },
    custodian: { id: 2, name: 'XP' },
    marketValue: '1000.00',
    marketPrice: '10.00000000',
    priceAsOf: '2026-08-27T20:05:53.000Z',
    valuation: 'MARKET',
    valuationReason: null,
    corporateEventHint: null,
    ...over,
  } as Position;
}

const COM_SUSPEITA = position({
  corporateEventHint: { ratio: '2.00', compatibleSplit: '1:2', question: PERGUNTA },
});

describe('PositionsComponent — suspeita de evento corporativo', () => {
  let fixture: ComponentFixture<PositionsComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(PositionsComponent);
    http = TestBed.inject(HttpTestingController);
  });

  function render(positions: Position[]): HTMLElement {
    fixture.detectChanges();
    for (const request of http.match(() => true)) {
      request.flush(request.request.url.includes('/portfolio/positions') ? positions : []);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  /** O ELEMENTO da nota, não o texto da página — lição da rodada do "sem cotação". */
  function notas(el: HTMLElement): HTMLElement[] {
    return [...el.querySelectorAll<HTMLElement>('.hint-row .hint')];
  }

  it('mostra a pergunta da API como veio, sem reescrever', () => {
    const el = render([COM_SUSPEITA]);
    const nota = notas(el)[0];

    expect(nota).toBeDefined();
    expect(nota.textContent?.replace(/\s+/g, ' ').trim()).toBe(PERGUNTA);
  });

  /**
   * O texto precisa continuar INTERROGATIVO na tela. Uma tela que afirmasse
   * "falta lançar um desdobramento" estaria errada metade das vezes — e o
   * texto da API existe exatamente para não afirmar.
   */
  it('a nota pergunta, não afirma', () => {
    const el = render([COM_SUSPEITA]);
    const texto = notas(el)[0].textContent ?? '';

    expect(texto).toContain('compatível com');
    expect(texto).toContain('Também pode ser apenas queda do papel');
    expect(texto).toContain('Confira');
    // Pelo negativo: nada de veredito.
    expect(texto).not.toMatch(/falta lançar|corrija|erro|inconsistente/i);
  });

  /**
   * Pelo negativo, e é o ponto do peso visual: nem marca de erro (o texto
   * existe para não afirmar) nem âmbar (nesta base o âmbar é divergência
   * MEDIDA — cobertura parcial, base mista —, e isto é uma dúvida).
   */
  it('não usa marca de erro nem de divergência medida', () => {
    const el = render([COM_SUSPEITA]);
    const linha = el.querySelector('.hint-row')!;

    expect(linha.querySelector('.ui-alert')).toBeNull();
    expect(linha.querySelector('[class*="badge"]')).toBeNull();
    expect(linha.querySelector('.is-negative')).toBeNull();
    expect(linha.querySelector('.warning')).toBeNull();
    expect(linha.getAttribute('role')).not.toBe('alert');
    expect(notas(el)[0].getAttribute('role')).toBe('note');
  });

  /**
   * `null` é o caso normal. Nada de linha vazia, nada de "sem suspeitas" —
   * silêncio anunciado é ruído.
   */
  it('sem suspeita, não renderiza nada — nem espaço reservado', () => {
    const el = render([position()]);

    expect(notas(el).length).toBe(0);
    expect(el.querySelectorAll('.hint-row').length).toBe(0);
    expect(el.textContent).not.toContain('sem suspeitas');
    expect(el.textContent).not.toContain('desdobramento');
  });

  /** Uma nota por posição suspeita, e colada NA linha dela. */
  it('a nota pertence à linha da posição que a gerou', () => {
    const outra = position({
      asset: { id: 9, ticker: 'VALE3', name: 'Vale', class: 'ACAO', currency: 'BRL' },
      corporateEventHint: null,
    } as Partial<Position>);
    const el = render([COM_SUSPEITA, outra]);

    expect(notas(el).length).toBe(1);
    const linhas = [...el.querySelectorAll('tbody tr')];
    const indiceDaNota = linhas.findIndex((l) => l.classList.contains('hint-row'));
    // A nota vem logo DEPOIS da linha do papel suspeito, não no fim da tabela.
    expect(linhas[indiceDaNota - 1].textContent).toContain('PETR4');
    expect(linhas[indiceDaNota - 1].textContent).not.toContain('VALE3');
  });

  /** Sem cotação a API não manda hint — e a tela não inventa um. */
  it('posição sem cotação não ganha suspeita', () => {
    const el = render([
      position({
        marketValue: null,
        marketPrice: null,
        priceAsOf: null,
        valuation: 'COST',
        valuationReason: 'Sem cotação para este ticker.',
        corporateEventHint: null,
      } as Partial<Position>),
    ]);

    expect(notas(el).length).toBe(0);
  });
});
