import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { PatrimonySnapshot } from '../../../core/models/patrimony.models';
import { PatrimonySeriesComponent } from './patrimony-series.component';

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

  function render(snapshots: PatrimonySnapshot[]): string {
    fixture.detectChanges();
    http.expectOne((r) => r.url === `${environment.apiUrl}/patrimony/snapshots`).flush(snapshots);
    fixture.detectChanges();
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
    http.expectOne((r) => r.url === `${environment.apiUrl}/patrimony/snapshots`).flush([]);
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
