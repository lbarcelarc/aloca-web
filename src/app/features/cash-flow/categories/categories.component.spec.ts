import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { Category } from '../../../core/models/cash-flow.models';
import { CategoriesComponent } from './categories.component';

function category(overrides: Partial<Category> = {}): Category {
  return {
    id: 'cat-1',
    name: 'Mercado',
    type: 'EXPENSE',
    color: '#1D4ED8',
    icon: null,
    isDefault: false,
    archivedAt: null,
    ...overrides,
  };
}

describe('CategoriesComponent', () => {
  let fixture: ComponentFixture<CategoriesComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(CategoriesComponent);
    http = TestBed.inject(HttpTestingController);
  });

  /** Responde a listagem que a tela dispara ao abrir. */
  function render(categories: Category[]) {
    fixture.detectChanges();
    const request = http.expectOne((r) => r.url === `${environment.apiUrl}/categories`);
    request.flush(categories);
    fixture.detectChanges();
    return { request, element: fixture.nativeElement as HTMLElement };
  }

  function text(element: HTMLElement): string {
    return (element.textContent ?? '').replace(/\s+/g, ' ');
  }

  function buttonsOf(row: Element): string[] {
    return [...row.querySelectorAll('button')].map((b) => (b.textContent ?? '').trim());
  }

  it('pede as arquivadas — esta é a única tela que precisa vê-las', () => {
    const { request } = render([]);

    expect(request.request.params.get('includeArchived')).toBe('true');
  });

  it('separa as arquivadas numa seção própria, dizendo o que elas ainda valem', () => {
    const { element } = render([
      category(),
      category({ id: 'cat-2', name: 'Lazer', archivedAt: '2026-08-20T10:00:00.000Z' }),
    ]);
    const content = text(element);

    expect(content).toContain('Arquivadas');
    expect(content).toContain('Não aparecem ao lançar');
    expect(content).toContain('continuam valendo no que já foi lançado');
    // A arquivada sai do grupo de despesas ativas.
    const despesas = element.querySelectorAll('section.group')[0];
    expect(text(despesas as HTMLElement)).not.toContain('Lazer');
  });

  it('categoria padrão não oferece excluir — a API recusaria', () => {
    const { element } = render([category({ isDefault: true })]);
    const row = element.querySelector('tbody tr') as Element;

    expect(buttonsOf(row)).toEqual(['Editar', 'Arquivar']);
  });

  it('categoria criada pelo usuário continua podendo ser excluída', () => {
    const { element } = render([category({ isDefault: false })]);
    const row = element.querySelector('tbody tr') as Element;

    expect(buttonsOf(row)).toEqual(['Editar', 'Arquivar', 'Excluir']);
  });

  it('arquivar troca a categoria de seção sem confirmação', () => {
    const { element } = render([category()]);

    [...element.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Arquivar')
      ?.click();
    fixture.detectChanges();

    const request = http.expectOne(`${environment.apiUrl}/categories/cat-1/archive`);
    expect(request.request.method).toBe('POST');
    request.flush(category({ archivedAt: '2026-08-20T10:00:00.000Z' }));
    fixture.detectChanges();

    expect(text(fixture.nativeElement as HTMLElement)).toContain('Arquivadas');
  });

  it('desarquivar devolve a categoria para o grupo do tipo dela', () => {
    const { element } = render([category({ archivedAt: '2026-08-20T10:00:00.000Z' })]);

    [...element.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Desarquivar')
      ?.click();
    fixture.detectChanges();

    http.expectOne(`${environment.apiUrl}/categories/cat-1/unarchive`).flush(category());
    fixture.detectChanges();

    expect(text(fixture.nativeElement as HTMLElement)).not.toContain('Arquivadas');
  });

  it('a recusa da exclusão vira a saída: a mensagem da API e o botão de arquivar', () => {
    // 409 não é falha da tela — é a API dizendo por que o registro precisa
    // continuar existindo. Quem escreve a explicação é ela, porque só ela sabe
    // se o caso é categoria padrão, lançamento ou orçamento.
    const { element } = render([category()]);

    [...element.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Excluir')
      ?.click();
    fixture.detectChanges();
    [...element.querySelectorAll<HTMLButtonElement>('.ui-form-actions button')]
      .find((b) => b.textContent?.trim() === 'Excluir')
      ?.click();
    fixture.detectChanges();

    http
      .expectOne(`${environment.apiUrl}/categories/cat-1`)
      .flush(
        { statusCode: 409, message: '"Mercado" tem 3 lançamento(s) e não pode ser excluída' },
        { status: 409, statusText: 'Conflict' },
      );
    fixture.detectChanges();

    const content = text(fixture.nativeElement as HTMLElement);
    expect(content).toContain('Não dá para excluir');
    expect(content).toContain('tem 3 lançamento(s)');
    expect(content).toContain('Arquivar');
  });

  it('exclusão que a API aceita responde 204 sem corpo', () => {
    const { element } = render([category()]);

    [...element.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Excluir')
      ?.click();
    fixture.detectChanges();
    [...element.querySelectorAll<HTMLButtonElement>('.ui-form-actions button')]
      .find((b) => b.textContent?.trim() === 'Excluir')
      ?.click();
    fixture.detectChanges();

    http
      .expectOne(`${environment.apiUrl}/categories/cat-1`)
      .flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();

    expect(text(fixture.nativeElement as HTMLElement)).toContain('Nenhuma categoria cadastrada');
  });
});
