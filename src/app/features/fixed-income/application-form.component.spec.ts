import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { ApplicationFormComponent } from './application-form.component';
import { figurasSemIdioma, figurasSobrescritas } from '../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../shared/testing/card-guard';

/**
 * O formulário existe para tornar IMPOSSÍVEL confundir os dois números da
 * taxa — 115% do CDI e 115% ao ano —, e não só para permitir os dois. Por
 * isso quase todo teste aqui é pelo negativo: o que a tela NÃO oferece e o que
 * o payload NÃO carrega.
 *
 * Tudo é lido do DOM RENDERIZADO. Método existir não prova que a tela usa, e
 * signal existir não prova que a tela mostra: um bloco de template que não
 * chega ao arquivo deixa o build verde e o componente funcionando por dentro.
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

describe('ApplicationFormComponent', () => {
  let fixture: ComponentFixture<ApplicationFormComponent>;
  let http: HttpTestingController;
  let element: HTMLElement;

  const CUSTODIANS_URL = `${environment.apiUrl}/custodians`;
  const APPLICATIONS_URL = `${environment.apiUrl}/fixed-income/applications`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(ApplicationFormComponent);
    http = TestBed.inject(HttpTestingController);
    element = fixture.nativeElement as HTMLElement;

    fixture.detectChanges();
    http
      .match((request) => request.url === CUSTODIANS_URL)
      .forEach((request) => request.flush([{ id: 1, name: 'Corretora Teste' }]));
    fixture.detectChanges();
    // O formulário não tem helper de render: o `beforeEach` É a renderização,
    // então a guarda roda aqui, uma vez por teste.
    guardas(element);
  });

  function text(): string {
    return (element.textContent ?? '').replace(/\u00a0/g, ' ');
  }

  function set(selector: string, value: string): void {
    const field = element.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    field.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function chooseMode(mode: 'INDEXED' | 'RESOLVED'): void {
    const radio = element.querySelector<HTMLInputElement>(`input[value="${mode}"]`)!;
    radio.click();
    fixture.detectChanges();
  }

  function fillCommon(): void {
    set('#fi-custodian', '1');
    set('#fi-principal', '10000,00');
    set('#fi-date', '2026-01-05');
  }

  function submit(): void {
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  it('não abre nenhum campo de taxa antes de a pessoa dizer como contratou', () => {
    // Um modo pré-selecionado devolveria o campo ambíguo de antes com rótulo
    // novo — e quem não lê o rótulo digita no que estiver aberto.
    expect(element.querySelector('#fi-rate')).toBeNull();
    expect(element.querySelector('#fi-index-percentage')).toBeNull();
    expect(element.querySelectorAll('input[value="INDEXED"]:checked').length).toBe(0);
    expect(element.querySelectorAll('input[value="RESOLVED"]:checked').length).toBe(0);
  });

  it('abre UM campo por vez, com a unidade colada nele', () => {
    chooseMode('INDEXED');
    expect(element.querySelector('#fi-index-percentage')).not.toBeNull();
    expect(element.querySelector('#fi-rate')).toBeNull();
    // A unidade é lida do sufixo COLADO no campo, não do texto solto da tela:
    // as duas unidades aparecem nas descrições das opções o tempo todo.
    expect(element.querySelector('.suffix')!.textContent).toContain('% do CDI');

    chooseMode('RESOLVED');
    expect(element.querySelector('#fi-rate')).not.toBeNull();
    expect(element.querySelector('#fi-index-percentage')).toBeNull();
    expect(element.querySelector('.suffix')!.textContent).toContain('% ao ano');
  });

  it('ecoa por extenso o que foi digitado, no significado do modo escolhido', () => {
    chooseMode('INDEXED');
    set('#fi-index-percentage', '115');
    expect(text()).toContain('115% do CDI');

    chooseMode('RESOLVED');
    set('#fi-rate', '13,65');
    expect(text()).toContain('13,65% ao ano');
  });

  it('manda indexPercentage em INDEXED, e NÃO manda contractedRate', () => {
    fillCommon();
    chooseMode('INDEXED');
    set('#fi-index-percentage', '115');
    submit();

    const request = http.expectOne(APPLICATIONS_URL);
    expect(request.request.body).toEqual({
      custodianId: 1,
      paperType: 'CDB',
      indexType: 'CDI',
      rateMode: 'INDEXED',
      indexPercentage: '115',
      principal: '10000.00',
      applicationDate: '2026-01-05',
    });
    // Pelo negativo: a chave nem existe. A API recusaria os dois juntos com
    // 400, e mandá-los seria transformar regra conhecida em erro de runtime.
    expect('contractedRate' in (request.request.body as object)).toBe(false);
  });

  it('manda contractedRate em RESOLVED, e NÃO manda indexPercentage', () => {
    fillCommon();
    chooseMode('RESOLVED');
    set('#fi-rate', '13,65');
    submit();

    const request = http.expectOne(APPLICATIONS_URL);
    expect(request.request.body).toEqual({
      custodianId: 1,
      paperType: 'CDB',
      indexType: 'CDI',
      rateMode: 'RESOLVED',
      contractedRate: '13.65',
      principal: '10000.00',
      applicationDate: '2026-01-05',
    });
    expect('indexPercentage' in (request.request.body as object)).toBe(false);
  });

  /**
   * A armadilha da tela: 115 digitado como percentual do CDI e 115 digitado
   * como taxa efetiva são o MESMO texto com significados mil vezes distantes.
   * Herdar o número de um modo no outro é exatamente o erro que a tela existe
   * para impedir.
   */
  it('trocar de modo LIMPA o número do modo abandonado', () => {
    fillCommon();
    chooseMode('RESOLVED');
    set('#fi-rate', '13,65');

    chooseMode('INDEXED');
    expect(element.querySelector<HTMLInputElement>('#fi-index-percentage')!.value).toBe('');
    // O eco do modo abandonado some junto com o número.
    expect(text()).not.toContain('O papel rende');
    expect(text()).not.toContain('Você contratou');

    // E a volta é o caso perigoso: o campo não pode reaparecer preenchido com
    // o número de uma tentativa anterior, que ninguém vai reconferir.
    chooseMode('RESOLVED');
    expect(element.querySelector<HTMLInputElement>('#fi-rate')!.value).toBe('');
    expect(text()).not.toContain('13,65% ao ano');

    chooseMode('INDEXED');
    set('#fi-index-percentage', '115');
    submit();

    const request = http.expectOne(APPLICATIONS_URL);
    expect(request.request.body).toEqual(
      expect.objectContaining({ rateMode: 'INDEXED', indexPercentage: '115' }),
    );
    expect(JSON.stringify(request.request.body)).not.toContain('13.65');
  });

  it('não oferece o modo indexado em papel prefixado, e diz por quê', () => {
    set('#fi-index', 'PREFIXADO');

    expect(element.querySelector('input[value="INDEXED"]')).toBeNull();
    expect(text()).toContain('Papel prefixado não tem indexador a resolver');
    // Só resta um modo, e o campo dele já está aberto.
    expect(element.querySelector('#fi-rate')).not.toBeNull();
  });

  /**
   * A API recusa IPCA em INDEXED com 400 e a razão escrita. Quem sabe o
   * indexador é o front, então esse 400 não pode chegar ao usuário — mesma
   * disciplina da rota de compra no cartão.
   */
  it('não oferece o modo indexado em IPCA, e diz por quê', () => {
    set('#fi-index', 'IPCA');

    expect(element.querySelector('input[value="INDEXED"]')).toBeNull();
    expect(text()).toContain('ainda não apura IPCA pela série real');
  });

  it('escolher INDEXED e depois trocar para IPCA não deixa o modo impossível de pé', () => {
    fillCommon();
    chooseMode('INDEXED');
    set('#fi-index-percentage', '115');
    set('#fi-index', 'IPCA');
    set('#fi-rate', '7,2');
    submit();

    const request = http.expectOne(APPLICATIONS_URL);
    expect(request.request.body).toEqual({
      custodianId: 1,
      paperType: 'CDB',
      indexType: 'IPCA',
      rateMode: 'RESOLVED',
      contractedRate: '7.2',
      principal: '10000.00',
      applicationDate: '2026-01-05',
    });
  });

  it('voltar de IPCA para CDI devolve a escolha à pessoa, sem modo pré-marcado', () => {
    set('#fi-index', 'IPCA');
    set('#fi-index', 'CDI');

    expect(element.querySelector('#fi-rate')).toBeNull();
    expect(element.querySelector('#fi-index-percentage')).toBeNull();
    expect(element.querySelectorAll('input[value="RESOLVED"]:checked').length).toBe(0);
  });

  it('não salva sem a escolha do modo, e cobra a escolha na tela', () => {
    fillCommon();
    submit();

    http.expectNone(APPLICATIONS_URL);
    expect(text()).toContain('Diga como a taxa foi contratada');
  });

  /** Não há PATCH de aplicação: o conserto é excluir e cadastrar de novo. */
  it('avisa que não haverá edição depois de salvar', () => {
    expect(text()).toContain('não há edição');
  });

  afterEach(() => {
    http.verify();
  });
});
