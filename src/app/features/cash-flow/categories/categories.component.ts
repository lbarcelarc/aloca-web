import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { parseApiError } from '../../../core/http/api-errors';
import { CashFlowType, Category } from '../../../core/models/cash-flow.models';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import { ModalComponent } from '../../../shared/components/modal.component';
import { CategoriesService } from '../services/categories.service';

/** Cor inicial de uma categoria nova — só um ponto de partida visual. */
const DEFAULT_COLOR = '#1D4ED8';

@Component({
  selector: 'app-categories',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ModalComponent, FieldErrorsComponent],
  template: `
    <header class="page-header">
      <h1>Categorias</h1>
      <button type="button" class="btn" (click)="openCreate('EXPENSE')">Nova categoria</button>
    </header>

    @if (loadError()) {
      <p class="form-error" role="alert">{{ loadError() }}</p>
    }

    @if (loading()) {
      <p class="muted">Carregando…</p>
    } @else if (service.categories().length === 0) {
      <div class="empty-state">
        <h2>Nenhuma categoria cadastrada</h2>
        <p>
          Toda transação pertence a uma categoria, e ela é de receita ou de despesa — o tipo do
          lançamento precisa bater com o tipo da categoria. Cadastre a primeira para começar a
          lançar.
        </p>
        <button type="button" class="btn" (click)="openCreate('EXPENSE')">Nova categoria</button>
      </div>
    } @else {
      @for (group of groups(); track group.type) {
        <section class="group">
          <header>
            <h2>{{ group.label }}</h2>
            <button type="button" class="btn link" (click)="openCreate(group.type)">
              + Nova categoria de {{ group.noun }}
            </button>
          </header>

          @if (group.items.length === 0) {
            <p class="muted">Nenhuma categoria de {{ group.noun }}.</p>
          } @else {
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Nome</th>
                    <th class="numeric">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  @for (category of group.items; track category.id) {
                    <tr>
                      <td>
                        <span class="dot" [style.background]="category.color ?? '#9ca3af'"></span>
                        {{ category.name }}
                      </td>
                      <td class="numeric">
                        <button type="button" class="btn link" (click)="openEdit(category)">
                          Editar
                        </button>
                        &nbsp;·&nbsp;
                        <button type="button" class="btn link" (click)="confirming.set(category)">
                          Excluir
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      }
    }

    @if (editing(); as target) {
      <app-modal
        [title]="target.id ? 'Editar categoria' : 'Nova categoria'"
        (dismiss)="closeForm()"
      >
        <form [formGroup]="form" (ngSubmit)="save()">
          @if (formError().general.length) {
            <div class="form-error" role="alert">
              @for (message of formError().general; track message) {
                <p>{{ message }}</p>
              }
            </div>
          }

          <div class="field">
            <label for="category-name">Nome</label>
            <input id="category-name" type="text" maxlength="80" formControlName="name" />
            @if (form.controls.name.touched && form.controls.name.invalid) {
              <app-field-errors [messages]="['Informe o nome da categoria.']" />
            }
            <app-field-errors [messages]="formError().fields['name'] ?? []" />
          </div>

          <div class="field">
            <label for="category-type">Tipo</label>
            <select id="category-type" formControlName="type">
              <option value="EXPENSE">Despesa</option>
              <option value="INCOME">Receita</option>
            </select>
            <span class="hint">
              @if (target.id) {
                O tipo não pode ser alterado depois da criação.
              } @else {
                Define quais lançamentos podem usar esta categoria.
              }
            </span>
          </div>

          <div class="field">
            <label for="category-color">Cor</label>
            <input id="category-color" type="color" formControlName="color" />
            <span class="hint">Usada para identificar a categoria nas listas e no orçamento.</span>
          </div>

          <div class="form-actions">
            <button type="button" class="btn secondary" (click)="closeForm()">Cancelar</button>
            <button type="submit" class="btn" [disabled]="saving()">
              {{ saving() ? 'Salvando…' : 'Salvar' }}
            </button>
          </div>
        </form>
      </app-modal>
    }

    @if (confirming(); as target) {
      <app-modal title="Excluir categoria" (dismiss)="confirming.set(null)">
        <p>
          Excluir <strong>{{ target.name }}</strong
          >? Ela deixa de aparecer ao lançar e o orçamento dela é descartado.
        </p>
        <p class="muted">
          Os lançamentos já feitos continuam mostrando o nome que a categoria tinha na época — a API
          guarda esse nome junto da transação.
        </p>
        <div class="form-actions">
          <button type="button" class="btn secondary" (click)="confirming.set(null)">
            Cancelar
          </button>
          <button type="button" class="btn danger" [disabled]="saving()" (click)="remove(target)">
            Excluir
          </button>
        </div>
      </app-modal>
    }
  `,
  styles: `
    .group {
      margin-bottom: 2rem;
    }
    .group > header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 0.75rem;
    }
    .group h2 {
      margin: 0;
      font-size: 1.0625rem;
    }
    .dot {
      display: inline-block;
      width: 0.625rem;
      height: 0.625rem;
      margin-right: 0.5rem;
      border-radius: 999px;
      vertical-align: baseline;
    }
    input[type='color'] {
      width: 4rem;
      height: 2.25rem;
      padding: 0.15rem;
    }
  `,
})
export class CategoriesComponent {
  protected readonly service = inject(CategoriesService);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required]],
    type: ['EXPENSE' as CashFlowType, [Validators.required]],
    color: [DEFAULT_COLOR],
  });

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly loadError = signal('');
  protected readonly editing = signal<Partial<Category> | null>(null);
  protected readonly confirming = signal<Category | null>(null);
  protected readonly formError = signal(parseApiError(null));

  /** Despesa vem primeiro: é onde o uso do dia a dia acontece. */
  protected readonly groups = computed(() => [
    {
      type: 'EXPENSE' as const,
      label: 'Despesas',
      noun: 'despesa',
      items: this.service.expenses(),
    },
    { type: 'INCOME' as const, label: 'Receitas', noun: 'receita', items: this.service.incomes() },
  ]);

  constructor() {
    this.service.list().subscribe({
      next: () => this.loading.set(false),
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível carregar as categorias.');
      },
    });
  }

  protected openCreate(type: CashFlowType): void {
    this.form.reset({ name: '', type, color: DEFAULT_COLOR });
    this.form.controls.type.enable();
    this.formError.set(parseApiError(null));
    this.editing.set({});
  }

  protected openEdit(category: Category): void {
    this.form.reset({
      name: category.name,
      type: category.type,
      color: category.color ?? DEFAULT_COLOR,
    });
    // O tipo é imutável na API (`UpdateCategoryDto` não o aceita): o campo fica
    // visível para dar contexto, mas desabilitado.
    this.form.controls.type.disable();
    this.formError.set(parseApiError(null));
    this.editing.set(category);
  }

  protected closeForm(): void {
    this.editing.set(null);
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;

    const { name, type, color } = this.form.getRawValue();
    const target = this.editing();
    const request = target?.id
      ? this.service.update(target.id, { name, color })
      : this.service.create({ name, type, color });

    this.saving.set(true);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.closeForm();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.formError.set(this.describe(error));
      },
    });
  }

  protected remove(category: Category): void {
    this.saving.set(true);
    this.service.remove(category.id).subscribe({
      next: () => {
        this.saving.set(false);
        this.confirming.set(null);
      },
      error: () => {
        this.saving.set(false);
        this.confirming.set(null);
        this.loadError.set('Não foi possível excluir a categoria.');
      },
    });
  }

  /** 409 é nome repetido dentro do mesmo tipo — erro do campo, não do formulário. */
  private describe(error: unknown) {
    if (error instanceof HttpErrorResponse && error.status === 409) {
      return {
        fields: { name: ['Já existe uma categoria com esse nome para esse tipo.'] },
        general: [],
      };
    }
    return parseApiError(error, ['name']);
  }
}
