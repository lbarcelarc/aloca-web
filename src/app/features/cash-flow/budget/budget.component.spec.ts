import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { Budget, Category } from '../../../core/models/cash-flow.models';
import { BudgetComponent } from './budget.component';
import { figurasSemIdioma, figurasSobrescritas } from '../../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../../shared/testing/card-guard';

/**
 * ⚠️ ESTA TELA NÃO TINHA COBERTURA NENHUMA — nem spec próprio, nem acidental:
 * `app-budget` não aparece em template nenhum, ela só existe pela rota. Era o
 * pior caso do levantamento, e é por isso que começa por aqui.
 *
 * O que o `card-guard` e o `figure-guard` afirmam só vale onde eles RODAM, e
 * eles rodam dentro do helper de render de cada spec. Sem spec, verde queria
 * dizer "não olhei".
 */
function categoria(overrides: Partial<Category> = {}): Category {
  return {
    id: 1,
    name: 'Mercado',
    type: 'EXPENSE',
    color: '#2b3e91',
    icon: null,
    isDefault: false,
    archivedAt: null,
    ...overrides,
  } as Category;
}

function budget(overrides: Partial<Budget> = {}): Budget {
  return {
    id: 10,
    categoryId: 1,
    category: categoria(),
    referenceMonth: '2026-08-01',
    limitAmount: '1200.00',
    spent: '480.00',
    ...overrides,
  } as Budget;
}

describe('BudgetComponent', () => {
  let fixture: ComponentFixture<BudgetComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(BudgetComponent);
    http = TestBed.inject(HttpTestingController);
  });

  function render(budgets: Budget[], categorias: Category[] = [categoria()]): HTMLElement {
    fixture.detectChanges();
    http.match((r) => r.url === `${environment.apiUrl}/budgets`).forEach((r) => r.flush(budgets));
    http
      .match((r) => r.url === `${environment.apiUrl}/categories`)
      .forEach((r) => r.flush(categorias));
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    // As guardas, em TODA renderização deste arquivo.
    // As três juntas: em sequência, a primeira que falha mascara as outras.
    expect({
      semIdioma: figurasSemIdioma(raiz),
      sobrescritas: figurasSobrescritas(raiz),
      foraDoCartao: superficiesForaDoCartao(raiz),
    }).toEqual({ semIdioma: [], sobrescritas: [], foraDoCartao: [] });
    return raiz;
  }

  const texto = (el: HTMLElement) => (el.textContent ?? '').replace(/ /g, ' ');

  it('mostra gasto e limite com os valores da API, e a porcentagem como rótulo', () => {
    const el = render([budget()]);

    expect(texto(el)).toContain('480,00');
    expect(texto(el)).toContain('1.200,00');
    expect(texto(el)).toContain('40% do limite');
  });

  it('a barra estourada muda de nível, e o número não é recalculado', () => {
    const el = render([budget({ spent: '1500.00' })]);

    expect(el.querySelector('.fill.over')).not.toBeNull();
    expect(texto(el)).toContain('1.500,00');
  });

  it('sem limite nenhum, o estado vazio manda definir', () => {
    const el = render([]);

    expect(el.querySelector('ul.budgets')).toBeNull();
    expect(texto(el)).toContain('Nenhum limite definido');
  });

  it('sem categoria de despesa, manda cadastrar categoria antes', () => {
    const el = render([], []);

    expect(texto(el)).toContain('você ainda não tem nenhuma');
  });
});
