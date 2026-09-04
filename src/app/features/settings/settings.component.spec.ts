import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { superficiesForaDoCartao } from '../../shared/testing/card-guard';
import { figurasSemIdioma, figurasSobrescritas } from '../../shared/testing/figure-guard';
import { assertIconesDecorativos } from '../../shared/testing/icon-guard';
import { SettingsComponent, formatUptime, iniciaisDe } from './settings.component';

const USER = {
  id: 1,
  email: 'lucas@aloca.test',
  name: 'Lucas',
  baseCurrency: 'BRL',
  timezone: 'America/Sao_Paulo',
  emailVerifiedAt: null,
  createdAt: '2026-08-18T21:00:00.000Z',
};

/**
 * Cartão de caixa, cartão de crédito e uma conta ARQUIVADA — a arquivada
 * existe no fixture só para provar que ela não aparece.
 */
const CONTAS = [
  {
    id: 3,
    name: 'Conta Inter',
    type: 'CHECKING',
    initialBalance: '0.00',
    initialDate: '2026-01-01',
    paidIncome: '0.00',
    paidExpense: '0.00',
    transfersIn: '0.00',
    transfersOut: '0.00',
    currentBalance: '6108.45',
    archivedAt: null,
    disregardedBeforeInitialDate: { count: 0, net: '0.00' },
  },
  {
    id: 7,
    name: 'Nubank',
    type: 'CREDIT_CARD',
    closingDay: 3,
    dueDay: 10,
    initialBalance: '0.00',
    initialDate: '2026-01-01',
    paidIncome: '0.00',
    paidExpense: '0.00',
    transfersIn: '0.00',
    transfersOut: '0.00',
    currentBalance: '-3106.40',
    archivedAt: null,
    disregardedBeforeInitialDate: { count: 0, net: '0.00' },
  },
  {
    id: 9,
    name: 'Conta velha',
    type: 'CHECKING',
    initialBalance: '0.00',
    initialDate: '2026-01-01',
    paidIncome: '0.00',
    paidExpense: '0.00',
    transfersIn: '0.00',
    transfersOut: '0.00',
    currentBalance: '0.00',
    archivedAt: '2026-06-01T00:00:00.000Z',
    disregardedBeforeInitialDate: { count: 0, net: '0.00' },
  },
];

describe('SettingsComponent', () => {
  let fixture: ComponentFixture<SettingsComponent>;
  let http: HttpTestingController;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(SettingsComponent);
    http = TestBed.inject(HttpTestingController);
    element = fixture.nativeElement as HTMLElement;
  });

  function load(
    options: { user?: unknown; healthFails?: boolean; accounts?: unknown[] } = {},
  ): string {
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/users/me`).flush(options.user ?? USER);
    http
      .match((r) => r.url === `${environment.apiUrl}/accounts`)
      .forEach((r) => r.flush(options.accounts ?? CONTAS));
    const health = http.expectOne(`${environment.apiUrl}/health`);
    if (options.healthFails) {
      health.error(new ProgressEvent('error'), { status: 0, statusText: 'sem resposta' });
    } else {
      health.flush({ status: 'ok', uptimeSeconds: 3600, timestamp: '2026-08-19T00:00:00.000Z' });
    }
    fixture.detectChanges();
    return (element.textContent ?? '').replace(/ /g, ' ');
  }

  it('mostra o perfil como leitura e diz por que não dá para editar', () => {
    const content = load();

    expect(content).toContain('Lucas');
    expect(content).toContain('lucas@aloca.test');
    expect(content).toContain('BRL');
    expect(content).toContain('America/Sao_Paulo');
    expect(content).toContain('18/08/2026');
    expect(content).toContain('Editar o perfil e trocar a senha ainda não estão nesta tela');
    // Campo desabilitado sugeriria que um dia habilita sozinho.
    expect(element.querySelectorAll('input')).toHaveLength(0);
  });

  it('não rotula o e-mail como não verificado', () => {
    // Não existe fluxo de verificação na API: o rótulo criaria uma pendência
    // que o usuário não tem como resolver.
    const content = load();

    expect(content).not.toContain('não verificado');
    expect(content).not.toContain('verificar e-mail');
  });

  it('explica o alcance real do logout', () => {
    const content = load();

    expect(content).toContain('encerra esta sessão neste navegador');
    expect(content).toContain('continua conectado até o acesso dele expirar');
    expect(content).toContain('ainda não dá para encerrar todas as sessões de uma vez');
  });

  it('mostra para qual API a tela está apontando', () => {
    const content = load();

    expect(content).toContain(environment.apiUrl);
  });

  it('distingue serviço no ar de serviço sem resposta', () => {
    expect(load()).toContain('no ar');

    fixture = TestBed.createComponent(SettingsComponent);
    http = TestBed.inject(HttpTestingController);
    element = fixture.nativeElement as HTMLElement;
    const content = load({ healthFails: true });

    expect(content).toContain('sem resposta');
    expect(content).toContain('hiberna depois de alguns minutos parado');
  });

  it('falha do perfil não derruba a tela', () => {
    fixture.detectChanges();
    http
      .expectOne(`${environment.apiUrl}/users/me`)
      .error(new ProgressEvent('error'), { status: 500, statusText: 'erro' });
    http
      .expectOne(`${environment.apiUrl}/health`)
      .flush({ status: 'ok', uptimeSeconds: 10, timestamp: '2026-08-19T00:00:00.000Z' });
    fixture.detectChanges();
    const content = (element.textContent ?? '').replace(/ /g, ' ');

    expect(content).toContain('Não foi possível carregar o perfil');
    // Os outros blocos seguem lá.
    expect(content).toContain('Sair desta sessão');
    expect(content).toContain('no ar');
  });
});

describe('formatUptime', () => {
  it('resume o tempo de pé em unidade legível', () => {
    expect(formatUptime(45)).toBe('45 s');
    expect(formatUptime(600)).toBe('10 min');
    expect(formatUptime(7200)).toBe('2 h');
    expect(formatUptime(172800)).toBe('2 dias');
  });

  it('não inventa valor para entrada inválida', () => {
    expect(formatUptime(Number.NaN)).toBe('');
    expect(formatUptime(-1)).toBe('');
  });
});

/**
 * O ÍNDICE DE CONTAS E CARTÕES — rodada 1 do redesign.
 *
 * Tudo aqui lê o DOM renderizado: método existir não prova que a tela usa, e
 * signal existir não prova que a tela mostra. É a regra da casa, e ela nasceu
 * de um bloco de template que não chegou ao arquivo com build verde e três de
 * quatro testes passando.
 */
describe('SettingsComponent · contas e cartões', () => {
  let fixture: ComponentFixture<SettingsComponent>;
  let http: HttpTestingController;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(SettingsComponent);
    http = TestBed.inject(HttpTestingController);
    element = fixture.nativeElement as HTMLElement;
  });

  /** Duas categorias, uma delas arquivada; duas corretoras; um ativo. */
  const CADASTROS = {
    categories: [
      {
        id: 1,
        name: 'Mercado',
        type: 'EXPENSE',
        color: null,
        icon: null,
        isDefault: false,
        archivedAt: null,
      },
      {
        id: 2,
        name: 'Antiga',
        type: 'EXPENSE',
        color: null,
        icon: null,
        isDefault: false,
        archivedAt: '2026-01-01',
      },
    ],
    custodians: [
      { id: 1, name: 'Clear' },
      { id: 2, name: 'Rico' },
    ],
    assets: [{ id: 1, ticker: 'ITSA4', name: 'Itausa', class: 'ACAO', currency: 'BRL' }],
  };

  function render(accounts: unknown[]): HTMLElement {
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/users/me`).flush(USER);
    http.match((r) => r.url === `${environment.apiUrl}/accounts`).forEach((r) => r.flush(accounts));
    http
      .match((r) => r.url === `${environment.apiUrl}/health`)
      .forEach((r) =>
        r.flush({ status: 'ok', uptimeSeconds: 60, timestamp: '2026-08-15T12:00:00.000Z' }),
      );
    for (const rota of ['categories', 'custodians', 'assets']) {
      http
        .match((r) => r.url === `${environment.apiUrl}/${rota}`)
        .forEach((r) => r.flush(CADASTROS[rota as keyof typeof CADASTROS]));
    }
    fixture.detectChanges();
    // AS TRÊS GUARDAS, em toda renderização deste arquivo. Ajustes era uma das
    // 44 telas de 54 que o levantamento achou sem guarda nenhuma: o spec
    // existia e voltava verde sem que ninguém olhasse para a superfície, para
    // o posto do número nem para o ícone.
    expect(superficiesForaDoCartao(element)).toEqual([]);
    expect(figurasSemIdioma(element)).toEqual([]);
    expect(figurasSobrescritas(element)).toEqual([]);
    assertIconesDecorativos(element);
    return element;
  }

  const linhas = () => Array.from(element.querySelectorAll('.cadastro li'));
  const texto = () => (element.textContent ?? '').replace(/ /g, ' ');

  it('lista conta e cartão, com o número de cada um', () => {
    render(CONTAS);

    expect(linhas()).toHaveLength(2);
    expect(texto()).toContain('Conta Inter');
    expect(texto()).toContain('Nubank');
    expect(texto()).toContain('6.108,45');
  });

  it('CARTÃO E CAIXA NÃO SÃO SOMADOS — não existe total nesta lista', () => {
    // O protótipo punha o cartão dentro de "Em conta" e somava. Aqui o
    // número de cada linha é o dela, e a soma (6108,45 - 3106,40 = 3002,05)
    // não pode aparecer em lugar nenhum.
    render(CONTAS);

    expect(texto()).not.toContain('3.002,05');
    expect(element.querySelector('.cadastro .total')).toBeNull();
  });

  it('a dívida do cartão aparece NEGATIVA, como a API a manda', () => {
    render(CONTAS);

    const cartao = linhas()[1];
    expect(cartao.textContent).toContain('Nubank');
    expect(cartao.querySelector('.valor')?.textContent ?? '').toContain('-');
    expect(cartao.textContent).toContain('3.106,40');
  });

  it('o cartão diz o dia de fechamento; a conta de caixa não inventa um', () => {
    render(CONTAS);

    expect(linhas()[1].textContent).toContain('fecha dia 3');
    expect(linhas()[0].textContent).not.toContain('fecha dia');
  });

  it('TESTE PELO NEGATIVO: conta arquivada não entra', () => {
    // Ela sai do consolidado; listá-la aqui a faria parecer conta esquecida.
    render(CONTAS);

    expect(texto()).not.toContain('Conta velha');
  });

  it('sem conta nenhuma, manda cadastrar em vez de mostrar lista vazia', () => {
    render([]);

    expect(element.querySelector('.cadastro')).toBeNull();
    expect(texto()).toContain('Nenhuma conta cadastrada ainda');
  });

  it('o disco de identidade mostra as iniciais, e não é uma imagem', () => {
    render(CONTAS);

    const disco = element.querySelector('.disco');
    expect(disco?.textContent?.trim()).toBe('L');
    expect(element.querySelectorAll('img')).toHaveLength(0);
  });

  /**
   * A CONTAGEM SAI DO SIGNAL, e o teste lê o DOM — método existir não prova
   * que a tela usa.
   */
  it('conta os cadastros, e nomeia as corretoras quando são poucas', () => {
    render(CONTAS);
    const itens = Array.from(element.querySelectorAll('.cadastros li')).map((li) =>
      (li.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
    expect(itens).toHaveLength(4);
    // duas categorias, uma arquivada — e "arquivada" é FATO, ao contrário de
    // "sem uso", que a API não sabe responder
    expect(itens[0]).toContain('2 categorias');
    expect(itens[0]).toContain('1 arquivada');
    // com três ou menos, os nomes dizem mais que o número
    expect(itens[1]).toContain('Clear, Rico');
    expect(itens[2]).toContain('1 cadastrado');
    // A quarta é AÇÃO, não cadastro: leva para fora de Ajustes.
    expect(itens[3]).toBe('Importar da B3');
  });

  /**
   * O ATALHO DA IMPORTAÇÃO — a linha que faltava do protótipo.
   *
   * Ela leva para `/investimentos/importar`, que é onde a feature mora: o
   * atalho é o que estava faltando, não a feature.
   *
   * ⚠️ **E ELE NÃO ESCREVE DATA NENHUMA.** O protótipo põe "Último arquivo:
   * 12 jul 2026"; a API não devolve data de importação, e escrevê-la seria a
   * mesma ficção do "3 sem uso". O teste pelo negativo é o que impede alguém
   * de "completar a paridade" depois.
   */
  it('o atalho da importação aponta para a tela dela, e não inventa data', () => {
    render(CONTAS);
    const link = Array.from(element.querySelectorAll('.cadastros a')).find(
      (a) => a.textContent?.trim() === 'Importar da B3',
    );

    expect(link?.getAttribute('href')).toBe('/investimentos/importar');
    const linha = link?.closest('li')?.textContent ?? '';
    expect(linha).not.toMatch(/último arquivo/i);
    /* ⚠️ NÃO É "sem dígito nenhum": o "3" de "B3" é dígito, e a primeira
       versão desta asserção reprovou o próprio nome da linha. O que não pode
       existir é DATA — que é o que o protótipo inventa ali. */
    expect(linha).not.toMatch(/\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d{2}-\d{2}/);
    expect(linha).not.toMatch(/jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez/i);
  });

  /**
   * TESTE PELO NEGATIVO — "3 sem uso" é do protótipo e é ficção.
   *
   * Nada em `Category`, `Asset` ou `Custodian` registra uso, e a API não
   * devolve contagem de lançamentos por categoria. Se alguém "completar" a
   * paridade com o protótipo escrevendo isso, o número seria um palpite com
   * cara de fato — a mesma classe do "Aloca+ desde março de 2026", que também
   * não entrou.
   */
  it('não escreve "sem uso" em lugar nenhum: a API não sabe responder isso', () => {
    render(CONTAS);
    expect(texto()).not.toContain('sem uso');
    expect(texto()).not.toContain('Aloca+');
  });

  /** UM DESTINO, UM NOME: a tela de destino não pode contradizer o menu. */
  it('o h1 nomeia o DESTINO, e não uma parte dele', () => {
    render(CONTAS);
    expect(element.querySelector('h1')?.textContent?.trim()).toBe('Ajustes');
    expect(element.querySelectorAll('h1')).toHaveLength(1);
  });
});

describe('iniciaisDe', () => {
  it('primeira e última palavra, no máximo duas letras', () => {
    expect(iniciaisDe('Lucas Barcelar')).toBe('LB');
    expect(iniciaisDe('Mago')).toBe('M');
    expect(iniciaisDe('Ana Maria de Souza')).toBe('AS');
  });

  it('devolve vazio quando não há nome — o disco não é renderizado', () => {
    // Círculo com nada dentro parece imagem que não carregou.
    expect(iniciaisDe('')).toBe('');
    expect(iniciaisDe('   ')).toBe('');
    expect(iniciaisDe(null)).toBe('');
    expect(iniciaisDe(undefined)).toBe('');
  });
});
