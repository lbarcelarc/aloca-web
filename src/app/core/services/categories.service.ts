import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CacheRegistry, ServerCache } from '../cache/server-cache';
import { Category, CreateCategoryPayload, UpdateCategoryPayload } from '../models/cash-flow.models';

/**
 * Categorias. Mesma escolha da lista de corretoras: fica num signal porque
 * três telas dependem dela — transações, orçamento e o próprio cadastro — e o
 * cold start do Render torna caro recarregar a cada navegação.
 *
 * ARQUIVADA NUNCA CHEGA A UM FORMULÁRIO DE LANÇAMENTO. A garantia é dupla, de
 * propósito: a API só devolve arquivada com `includeArchived=true`, e aqui
 * `incomes`/`expenses` filtram por `archivedAt` de novo. A segunda barreira
 * existe porque a tela de categorias PRECISA carregar as arquivadas para poder
 * desarquivá-las, e ela compartilha este signal com quem lança.
 */
@Injectable({ providedIn: 'root' })
export class CategoriesService implements ServerCache {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/categories`;

  private readonly categoriesSignal = signal<Category[]>([]);
  readonly categories = this.categoriesSignal.asReadonly();

  /** Lançar receita só aceita categoria de receita — a API recusa o contrário. */
  readonly incomes = computed(() => this.active().filter((item) => item.type === 'INCOME'));
  readonly expenses = computed(() => this.active().filter((item) => item.type === 'EXPENSE'));
  readonly archived = computed(() => this.categories().filter((item) => !!item.archivedAt));

  private readonly active = computed(() => this.categories().filter((item) => !item.archivedAt));

  private loaded = false;
  /** O último recorte pedido, para a recarga manter o que a tela mostrava. */
  private includedArchived = false;

  constructor() {
    inject(CacheRegistry).register(this);
  }

  /** Recarga disparada por qualquer escrita do app — ver `CacheRegistry`. */
  refreshAfterWrite(): void {
    if (!this.loaded) return;
    this.list(this.includedArchived).subscribe({ error: () => undefined });
  }

  /**
   * `includeArchived` é a string exata que a API espera; ela ignora '1'/'yes'
   * de propósito, porque o default protege o invariante de não oferecer
   * categoria arquivada em lançamento novo.
   */
  list(includeArchived = false): Observable<Category[]> {
    const params = includeArchived
      ? new HttpParams().set('includeArchived', 'true')
      : new HttpParams();
    this.includedArchived = includeArchived;
    return this.http.get<Category[]>(this.url, { params }).pipe(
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
      .pipe(tap((updated) => this.replace(updated)));
  }

  /** Some da seleção de lançamento novo; continua valendo no que já foi lançado. */
  archive(id: string): Observable<Category> {
    return this.http
      .post<Category>(`${this.url}/${id}/archive`, {})
      .pipe(tap((updated) => this.replace(updated)));
  }

  unarchive(id: string): Observable<Category> {
    return this.http
      .post<Category>(`${this.url}/${id}/unarchive`, {})
      .pipe(tap((updated) => this.replace(updated)));
  }

  /** 204 sem corpo. A API recusa com 409 quando há histórico — ver a tela. */
  remove(id: string): Observable<unknown> {
    return this.http
      .delete(`${this.url}/${id}`)
      .pipe(tap(() => this.categoriesSignal.update((all) => all.filter((item) => item.id !== id))));
  }

  /** Toda resposta de escrita devolve a categoria inteira: trocamos no lugar. */
  private replace(updated: Category): void {
    this.categoriesSignal.update((all) =>
      sortByName(all.map((item) => (item.id === updated.id ? updated : item))),
    );
  }
}

/** A API devolve a lista ordenada por nome; mantemos a ordem ao inserir. */
function sortByName(categories: Category[]): Category[] {
  return [...categories].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}
