import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { ImportPreview } from '../../../core/models/import.models';
import { ImportComponent } from './import.component';

function preview(overrides: Partial<ImportPreview> = {}): ImportPreview {
  return {
    fileName: 'b3.csv',
    fileHash: 'a'.repeat(64),
    headers: ['Data do Negócio', 'Código de Negociação'],
    columnMapping: { date: 'Data do Negócio', ticker: 'Código de Negociação' },
    rowCount: 5,
    importable: 5,
    duplicates: 0,
    rejected: [],
    rejectedCount: 0,
    rejectedTruncated: false,
    noteCosts: [],
    tradesWithoutFees: 0,
    newAssets: [],
    newCustodians: [],
    positions: [
      {
        ticker: 'PETR4',
        custodianName: 'XP',
        quantity: '120.00000000',
        avgPrice: '39.08240000',
        hadPreviousPosition: false,
      },
    ],
    warnings: ['EVENTOS CORPORATIVOS NÃO SÃO IMPORTADOS.'],
    trades: [],
    tradesTruncated: false,
    ...overrides,
  };
}

describe('ImportComponent', () => {
  let fixture: ComponentFixture<ImportComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(ImportComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    // A lista de lotes é pedida na abertura.
    http.expectOne(`${environment.apiUrl}/imports`).flush([]);
    fixture.detectChanges();
  });

  function text(): string {
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/ /g, ' ');
  }

  /** Coloca a tela no estado de conferência, sem passar por <input file>. */
  function conferir(data: ImportPreview): void {
    const component = fixture.componentInstance as unknown as {
      file: { set(value: File): void };
      preview: { set(value: ImportPreview): void };
    };
    component.file.set(new File(['x'], 'b3.csv'));
    component.preview.set(data);
    fixture.detectChanges();
  }

  it('mostra a conferência de posição, que é o ponto do preview', () => {
    conferir(preview());

    expect(text()).toContain('A posição que vai ficar');
    expect(text()).toContain('PETR4');
    // O preço médio conferido é o que se compara com o extrato. O pipe corta
    // zeros à direita: "39.08240000" da API vira "R$ 39,0824" na tela.
    expect(text()).toContain('R$ 39,0824');
    expect(text()).toContain('Compare com o extrato da sua corretora');
  });

  it('mostra o aviso de eventos corporativos junto dos números, não escondido', () => {
    conferir(preview());
    expect(text()).toContain('EVENTOS CORPORATIVOS NÃO SÃO IMPORTADOS');
  });

  it('diz que a taxa por negócio é rateio, não o valor real da operação', () => {
    conferir(preview({ tradesWithoutFees: 3 }));

    expect(text()).toContain('rateia proporcionalmente ao valor financeiro');
    expect(text()).toContain('rateio, não o valor real daquela operação');
    // E o aviso de quantos ficaram sem taxa.
    expect(text()).toContain('3 negócio(s) sem taxa');
  });

  it('não deixa importar antes de a pessoa marcar que leu os avisos', () => {
    conferir(preview());

    const botao = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(
      (item) => (item.textContent ?? '').includes('Importar'),
    );
    expect(botao?.disabled).toBe(true);
  });

  it('abre o remapeamento quando a API não reconhece as colunas', () => {
    const component = fixture.componentInstance as unknown as {
      file: { set(value: File): void };
      confer(): void;
    };
    component.file.set(new File(['x'], 'estranho.csv'));
    component.confer();

    http.expectOne(`${environment.apiUrl}/imports/b3/preview`).flush(
      {
        message: 'Não consegui identificar todas as colunas necessárias.',
        headers: ['Dia', 'Operacao', 'Papel'],
        missingFields: ['date', 'side'],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();

    // O 400 de detecção não é beco: vira o formulário de correção.
    expect(text()).toContain('De qual coluna vem cada informação?');
    expect(text()).toContain('Dia');
    expect(text()).toContain('faltando');
  });
});
