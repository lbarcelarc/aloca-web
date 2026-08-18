import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  Category,
  CreateCategoryPayload,
  UpdateCategoryPayload,
} from '../../../core/models/cash-flow.models';

/**
 * Categorias. Mesma escolha da lista de custodiantes: fica num signal porque
 * três telas dependem dela — transações, orçamento e o próprio cadastro — e o
 * cold start do Render torna caro recarregar a cada navegação.
 */
@Injectable({ providedIn: 'root' })
export class CategoriesService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/categories`;

  private readonly categoriesSignal = signal<Category[]>([]);
  readonly categories = this.categoriesSignal.asReadonly();

  /** Lançar receita só aceita categoria de receita — a API recusa o contrário. */
  readonly incomes = computed(() => this.categories().filter((item) => item.type === 'INCOME'));
  readonly expenses = computed(() => this.categories().filter((item) => item.type === 'EXPENSE'));

  private loaded = false;

  list(): Observable<Category[]> {
    return this.http.get<Category[]>(this.url).pipe(
      tap((categories) => {
        this.categoriesSignal.set(categories);
        this.loaded = true;
      }),
    );
  }

  /** Evita refazer a chamada a cada navegação entre as telas irmãs. */
  ensureLoaded(): void {
    if (this.loaded) return;
    this.list().subscribe({ error: () => undefined });
  }

  create(payload: CreateCategoryPayload): Observable<Category> {
    return this.http
      .post<Category>(this.url, payload)
      .pipe(tap((created) => this.categoriesSignal.update((all) => sortByName([...all, created]))));
  }

  update(id: string, payload: UpdateCategoryPayload): Observable<Category> {
    return this.http
      .patch<Category>(`${this.url}/${id}`, payload)
      .pipe(
        tap((updated) =>
          this.categoriesSignal.update((all) =>
            sortByName(all.map((item) => (item.id === id ? updated : item))),
          ),
        ),
      );
  }

  remove(id: string): Observable<unknown> {
    return this.http
      .delete(`${this.url}/${id}`)
      .pipe(tap(() => this.categoriesSignal.update((all) => all.filter((item) => item.id !== id))));
  }
}

/** A API devolve a lista ordenada por nome; mantemos a ordem ao inserir. */
function sortByName(categories: Category[]): Category[] {
  return [...categories].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}
