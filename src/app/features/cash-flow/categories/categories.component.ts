import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { parseApiError } from '../../../core/http/api-errors';
import { CashFlowType, Category } from '../../../core/models/cash-flow.models';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import { ModalComponent } from '../../../shared/components/modal.component';
import { CategoriesService } from '../services/categories.service';
import { CardComponent } from '../../../shared/components/card.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state.component';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { DataTableDirective } from '../../../shared/directives/data-table.directive';

/** Cor inicial de uma categoria nova — só um ponto de partida visual. */
const DEFAULT_COLOR = '#1D4ED8';

@Component({
  selector: 'app-categories',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    ModalComponent,
    FieldErrorsComponent,
    CardComponent,
    EmptyStateComponent,
    ButtonDirective,
    DataTableDirective,
  ],
  templateUrl: './categories.component.html',
  styleUrl: './categories.component.scss',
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
