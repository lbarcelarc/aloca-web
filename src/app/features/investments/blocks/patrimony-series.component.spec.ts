import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { PatrimonySnapshot } from '../../../core/models/patrimony.models';
import { PatrimonySeriesComponent } from './patrimony-series.component';
import { figurasSemIdioma, figurasSobrescritas } from '../../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../../shared/testing/card-guard';

function snapshot(month: string, acao: string, total: string): PatrimonySnapshot {
  return {
    referenceMonth: `${month}-01`,
    basis: 'COST',
    answers: 'Quanto eu aportei ao longo do tempo',
    doesNotAnswer:
      'Quanto meu patrimônio rendeu — isso exige preço de mercado (basis MARKET), que o sistema ainda não tem',
    cutoffDate: `${month}-31`,
    total,
    byClass: [
      { assetClass: 'ACAO', value: acao },
      { assetClass: 'BDR', value: '0.00' },
      { assetClass: 'CRIPTO', value: '0.00' },
      { assetClass: 'RENDA_FIXA', value: '0.00' },
    ],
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
   * permite dizer que a série a mercado é curta porque só é capturável, e
   * não porque falhou. Pedir as duas numa consulta só devolveria dois
   * pontos por mês sem dizer qual é qual.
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

    expect(text).toContain('base mista');
    expect(text).toContain('patrimônio a custo');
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
});

/**
 * DUAS SÉRIES, NUNCA UMA LINHA QUE MUDA DE BASE NO MEIO.
 *
 * O degrau entre "quanto eu aportei" e "quanto vale" pareceria rendimento,
 * e é exatamente para impedir isso que o campo `basis` existe desde o
 * primeiro ponto gravado.
 *
 * E a série a mercado NASCE CURTA: a de custo é reconstruível do ledger
 * inteiro, a de mercado só é capturável um fechamento por vez. Um ponto ao
 * lado de sete é o estado correto, não erro de carregamento — e a tela
 * precisa dizer por quê.
 */
describe('PatrimonySeriesComponent — as duas bases', () => {
  let fixture: ComponentFixture<PatrimonySeriesComponent>;
  let http: HttpTestingController;

  const mercado = (month: string, total: string): PatrimonySnapshot => ({
    ...snapshot(month, total, total),
    basis: 'MARKET',
    answers: 'Quanto meu patrimônio valia no fechamento do mês',
    doesNotAnswer: 'Quanto eu aportei, e nada antes do primeiro fechamento capturado',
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

  it('explica por que a série a mercado é mais curta, com os dois números', () => {
    fixture.detectChanges();
    flush(COST, MARKET);
    setBasis('MARKET');
    const text = flush(COST, MARKET);

    expect(text).toContain('A série a mercado tem 1 mês(es)');
    expect(text).toContain('2 da série a custo');
    expect(text).toContain('esperado, não erro');
  });

  it('TESTE PELO NEGATIVO: com as duas do mesmo tamanho, a explicação some', () => {
    fixture.detectChanges();
    flush(COST, [mercado('2026-01', '1000.00'), mercado('2026-02', '2000.00')]);
    setBasis('MARKET');
    const text = flush(COST, [mercado('2026-01', '1000.00'), mercado('2026-02', '2000.00')]);

    expect(text).not.toContain('esperado, não erro');
  });

  it('série a mercado VAZIA não oferece reconstruir — não há o que reconstruir', () => {
    // A de custo é reconstruível do ledger; a de mercado não é, porque o
    // preço de um mês passado não existe no sistema. Oferecer o backfill
    // aqui levaria a uma recusa da API.
    fixture.detectChanges();
    flush(COST, []);
    setBasis('MARKET');
    const text = flush(COST, []);

    expect(text).toContain('não é reconstruível');
    expect(text).toContain('Gravar o mês fechado');
  });
});
