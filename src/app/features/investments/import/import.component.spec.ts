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
    // Na abertura: a lista de lotes e o cadastro de corretoras.
    http.expectOne((r) => r.url === `${environment.apiUrl}/imports`).flush([]);
    http
      .match((r) => r.url === `${environment.apiUrl}/custodians`)
      .forEach((r) => r.flush([{ id: 1, name: 'XP' }]));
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
    expect(text()).toContain('3 negócios sem taxa');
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

  it('bloqueia a importação enquanto houver corretora sem decisão', () => {
    conferir(preview({ newCustodians: [{ name: 'XP INVESTIMENTOS CCTVM S/A', tradeCount: 3 }] }));

    const importar = () =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((item) =>
        (item.textContent ?? '').includes('Importar'),
      );

    const component = fixture.componentInstance as unknown as {
      acknowledged: { set(value: boolean): void };
      decide(institution: string, value: string): void;
    };
    // Mesmo com os avisos marcados, a decisão pendente segura o botão.
    component.acknowledged.set(true);
    fixture.detectChanges();
    expect(importar()?.disabled).toBe(true);

    component.decide('XP INVESTIMENTOS CCTVM S/A', '1');
    fixture.detectChanges();
    expect(importar()?.disabled).toBe(false);
  });

  it('sugere a corretora parecida sem aplicá-la sozinha', () => {
    conferir(preview({ newCustodians: [{ name: 'XP INVESTIMENTOS CCTVM S/A', tradeCount: 3 }] }));

    // A sugestão aparece…
    expect(text()).toContain('Parece com');
    expect(text()).toContain('XP');
    // …e a decisão continua pendente até alguém confirmar.
    const component = fixture.componentInstance as unknown as {
      undecided(): unknown[];
    };
    expect(component.undecided().length).toBe(1);
  });

  it('manda a chave de custodianIds com a grafia EXATA do arquivo', () => {
    // Teste pelo negativo: a API compara por igualdade sensível a
    // maiúsculas. Qualquer trim/lowercase no caminho faz o mapeamento não
    // valer e o import cria a corretora duplicada em silêncio.
    const grafia = '  XP Investimentos CCTVM S/A  ';
    conferir(preview({ newCustodians: [{ name: grafia, tradeCount: 1 }] }));

    const component = fixture.componentInstance as unknown as {
      decide(institution: string, value: string): void;
      acknowledged: { set(value: boolean): void };
      confirm(): void;
    };
    component.decide(grafia, '1');
    component.acknowledged.set(true);
    component.confirm();

    const request = http.expectOne(`${environment.apiUrl}/imports/b3/confirm`);
    const body = request.request.body as FormData;
    const enviado = JSON.parse(body.get('custodianIds') as string) as Record<string, unknown>;

    expect(Object.keys(enviado)).toEqual([grafia]);
    // O VALOR é inteiro — a API recusa o mapa com id que não seja número.
    // `toBe(1)` já falharia com `'1'`, e o `typeof` deixa a razão explícita
    // para quem ler a falha.
    expect(enviado[grafia]).toBe(1);
    expect(typeof enviado[grafia]).toBe('number');
    request.flush({ batchId: 2, operationCount: 1 });
  });

  it('no 404 da corretora, devolve só aquela decisão e mantém as outras', () => {
    conferir(
      preview({
        newCustodians: [
          { name: 'XP INVESTIMENTOS CCTVM S/A', tradeCount: 1 },
          { name: 'Rico Investimentos', tradeCount: 1 },
        ],
      }),
    );

    const component = fixture.componentInstance as unknown as {
      decide(institution: string, value: string): void;
      decisionOf(institution: string): string | undefined;
      acknowledged: { set(value: boolean): void };
      confirm(): void;
    };
    component.decide('XP INVESTIMENTOS CCTVM S/A', '1');
    component.decide('Rico Investimentos', 'sumida-id');
    component.acknowledged.set(true);
    component.confirm();

    http
      .expectOne(`${environment.apiUrl}/imports/b3/confirm`)
      .flush(
        { message: 'Corretora sumida-id (mapeada para "Rico Investimentos") não encontrada' },
        { status: 404, statusText: 'Not Found' },
      );
    http.match((r) => r.url === `${environment.apiUrl}/custodians`).forEach((r) => r.flush([]));
    fixture.detectChanges();

    // A que falhou volta a pendente; a outra continua decidida.
    expect(component.decisionOf('Rico Investimentos')).toBeUndefined();
    expect(component.decisionOf('XP INVESTIMENTOS CCTVM S/A')).toBe('1');
    expect(text()).toContain('Rico Investimentos');
  });

  /**
   * O BOTÃO DO CAMPO DE ARQUIVO ESTAVA EM INGLÊS ("Choose File / No file
   * chosen"): esse texto vive no shadow DOM do controle e não é alcançável
   * por `lang` nem por CSS.
   *
   * O controle NÃO foi trocado por um custom — continua sendo um
   * `<input type="file">`, com seletor nativo, `accept` e acessibilidade
   * próprios. O que mudou é quem aparece.
   */
  describe('campo de arquivo', () => {
    it('o gatilho visível está em português e aciona o input nativo', () => {
      const root = fixture.nativeElement as HTMLElement;
      const trigger = root.querySelector('label[for="csv"].ui-button');

      expect(trigger?.textContent?.trim()).toBe('Escolher arquivo');
      expect(text()).toContain('Nenhum arquivo escolhido');
    });

    it('TESTE PELO NEGATIVO: o input continua na árvore, apenas fora da vista', () => {
      // `display: none` ou remover o input tiraria o controle do foco e do
      // leitor de tela — o `<label for>` não é focável por si.
      const root = fixture.nativeElement as HTMLElement;
      const input = root.querySelector('input#csv[type="file"]') as HTMLInputElement;

      expect(input).not.toBeNull();
      expect(input.classList).toContain('file-native');
      expect(input.hasAttribute('hidden')).toBe(false);
      expect(input.disabled).toBe(false);
      // O `accept` é o que faz o seletor do sistema abrir só em CSV.
      expect(input.getAttribute('accept')).toBe('.csv,text/csv');
    });

    it('mostra o nome do arquivo escolhido no lugar do texto do navegador', () => {
      const component = fixture.componentInstance as unknown as {
        file: { set(value: File): void };
      };
      component.file.set(new File(['x'], 'negociacao-2026.csv'));
      fixture.detectChanges();

      expect(text()).toContain('negociacao-2026.csv');
      expect(text()).not.toContain('Nenhum arquivo escolhido');
    });
  });
});
