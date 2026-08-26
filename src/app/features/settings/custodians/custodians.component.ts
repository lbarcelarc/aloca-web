import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Custodian } from '../../../core/models/portfolio.models';
import { parseApiError } from '../../../core/http/api-errors';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import { CardComponent } from '../../../shared/components/card.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state.component';
import { SkeletonComponent } from '../../../shared/components/skeleton.component';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { DataTableDirective } from '../../../shared/directives/data-table.directive';
import { ModalComponent } from '../../../shared/components/modal.component';
import { CustodiansService } from '../../../core/services/custodians.service';
import { ControlA11yDirective } from '../../../shared/a11y/control-a11y.directive';
import { FormA11yDirective } from '../../../shared/a11y/form-a11y.directive';

@Component({
  selector: 'app-custodians',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ControlA11yDirective,
    FormA11yDirective,
    ReactiveFormsModule,
    ModalComponent,
    FieldErrorsComponent,
    CardComponent,
    EmptyStateComponent,
    SkeletonComponent,
    ButtonDirective,
    DataTableDirective,
  ],
  templateUrl: './custodians.component.html',
})
export class CustodiansComponent {
  protected readonly service = inject(CustodiansService);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required]],
  });

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly loadError = signal('');
  protected readonly editing = signal<Partial<Custodian> | null>(null);
  protected readonly confirming = signal<Custodian | null>(null);
  protected readonly formError = signal(parseApiError(null));

  constructor() {
    this.service.list().subscribe({
      next: () => this.loading.set(false),
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível carregar as corretoras.');
      },
    });
  }

  protected openCreate(): void {
    this.form.reset({ name: '' });
    this.formError.set(parseApiError(null));
    this.editing.set({});
  }

  protected openEdit(custodian: Custodian): void {
    this.form.reset({ name: custodian.name });
    this.formError.set(parseApiError(null));
    this.editing.set(custodian);
  }

  protected closeForm(): void {
    this.editing.set(null);
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;

    const { name } = this.form.getRawValue();
    const target = this.editing();
    const request = target?.id ? this.service.update(target.id, name) : this.service.create(name);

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

  protected remove(custodian: Custodian): void {
    this.saving.set(true);
    this.service.remove(custodian.id).subscribe({
      next: () => {
        this.saving.set(false);
        this.confirming.set(null);
      },
      error: () => {
        this.saving.set(false);
        this.confirming.set(null);
        this.loadError.set('Não foi possível excluir a corretora.');
      },
    });
  }

  /** 409 é nome duplicado — erro do campo, não do formulário. */
  private describe(error: unknown) {
    if (error instanceof HttpErrorResponse && error.status === 409) {
      return { fields: { name: ['Já existe uma corretora com esse nome.'] }, general: [] };
    }
    return parseApiError(error, ['name']);
  }
}
