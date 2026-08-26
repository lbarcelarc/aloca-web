import { HttpErrorResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { parseApiError } from '../../../core/http/api-errors';
import { CashFlowType, Category } from '../../../core/models/cash-flow.models';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import { ModalComponent } from '../../../shared/components/modal.component';
import { CategoriesService } from '../../../core/services/categories.service';
import { CardComponent } from '../../../shared/components/card.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state.component';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { DataTableDirective } from '../../../shared/directives/data-table.directive';
import {
  CATEGORY_PALETTE,
  categoryColor,
  suggestCategoryColor,
} from '../../../shared/format/category-color';
import { ControlA11yDirective } from '../../../shared/a11y/control-a11y.directive';
import { FormA11yDirective } from '../../../shared/a11y/form-a11y.directive';

@Component({
  selector: 'app-categories',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ControlA11yDirective,
    FormA11yDirective,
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

  /**
   * A cor que a tela mostra — a gravada, ou a da paleta pelo id quando a
   * categoria não tem uma. Ver `shared/format/category-color.ts`.
   */
  protected readonly cor = categoryColor;

  /** Cor de partida de uma categoria nova: a menos usada do tipo escolhido. */
  private suggested(type: CashFlowType): string {
    const irmas = type === 'INCOME' ? this.service.incomes() : this.service.expenses();
    return suggestCategoryColor(irmas);
  }

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required]],
    type: ['EXPENSE' as CashFlowType, [Validators.required]],
    color: [CATEGORY_PALETTE[0] as string],
  });

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly loadError = signal('');
  protected readonly editing = signal<Partial<Category> | null>(null);
  protected readonly confirming = signal<Category | null>(null);
  protected readonly formError = signal(parseApiError(null));
  /**
   * Recusa da API ao excluir: categoria padrão, ou categoria com histórico. A
   * mensagem vem pronta da API dizendo qual é o caso — e o caminho é sempre o
   * mesmo, arquivar, então o próprio aviso oferece o botão.
   */
  protected readonly blocked = signal('');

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

  /** Arquivadas ficam juntas, dos dois tipos: é uma lista de resgate. */
  protected readonly archived = this.service.archived;

  constructor() {
    // Esta é a única tela que pede as arquivadas: é aqui que se desarquiva.
    this.service.list(true).subscribe({
      next: () => this.loading.set(false),
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível carregar as categorias.');
      },
    });
  }

  protected openCreate(type: CashFlowType): void {
    this.form.reset({ name: '', type, color: this.suggested(type) });
    this.form.controls.type.enable();
    this.formError.set(parseApiError(null));
    this.editing.set({});
  }

  protected openEdit(category: Category): void {
    this.form.reset({
      name: category.name,
      type: category.type,
      color: categoryColor(category),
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
    this.blocked.set('');
    this.service.remove(category.id).subscribe({
      next: () => {
        this.saving.set(false);
        this.confirming.set(null);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        // 409 não é falha: é a API dizendo por que aquele registro precisa
        // continuar existindo. A mensagem dela nomeia o caso e o modal passa
        // a oferecer o arquivamento, que é a saída.
        if (error instanceof HttpErrorResponse && error.status === 409) {
          this.blocked.set(messageOf(error));
          return;
        }
        this.confirming.set(null);
        this.loadError.set('Não foi possível excluir a categoria.');
      },
    });
  }

  protected archive(category: Category): void {
    this.run(this.service.archive(category.id), 'Não foi possível arquivar a categoria.');
  }

  protected unarchive(category: Category): void {
    this.run(this.service.unarchive(category.id), 'Não foi possível desarquivar a categoria.');
  }

  /** Arquivar/desarquivar não tem confirmação: são reversíveis um no outro. */
  private run(request: Observable<Category>, failure: string): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.loadError.set('');
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.confirming.set(null);
        this.blocked.set('');
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.loadError.set(
          error instanceof HttpErrorResponse && error.status === 409 ? messageOf(error) : failure,
        );
      },
    });
  }

  /**
   * 409 é nome repetido dentro do mesmo tipo — erro do campo, não do
   * formulário. A mensagem vem da API porque ela distingue os dois casos: se
   * quem ocupa o nome está arquivada, o caminho é desarquivar, e inventar aqui
   * uma frase genérica esconderia justamente essa saída.
   */
  private describe(error: unknown) {
    if (error instanceof HttpErrorResponse && error.status === 409) {
      return { fields: { name: [messageOf(error)] }, general: [] };
    }
    return parseApiError(error, ['name']);
  }
}

/** A mensagem que a API escreveu, que é mais específica que qualquer genérica. */
function messageOf(error: HttpErrorResponse): string {
  const body = error.error as { message?: string | string[] } | null;
  const message = Array.isArray(body?.message) ? body?.message[0] : body?.message;
  return message ?? 'Não foi possível concluir essa ação.';
}
