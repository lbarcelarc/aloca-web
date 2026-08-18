import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Custodian } from '../../../core/models/portfolio.models';
import { parseApiError } from '../../../core/http/api-errors';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import { ModalComponent } from '../../../shared/components/modal.component';
import { CustodiansService } from '../../../core/services/custodians.service';

@Component({
  selector: 'app-custodians',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ModalComponent, FieldErrorsComponent],
  template: `
    <header class="page-header">
      <h1>Custodiantes</h1>
      <button type="button" class="btn" (click)="openCreate()">Nova corretora</button>
    </header>

    @if (loadError()) {
      <p class="form-error" role="alert">{{ loadError() }}</p>
    }

    @if (loading()) {
      <p class="muted">Carregando…</p>
    } @else if (service.custodians().length === 0) {
      <div class="empty-state">
        <h2>Nenhuma corretora cadastrada</h2>
        <p>
          O custodiante é onde o ativo fica de fato guardado, e toda operação precisa de um.
          Cadastre a primeira para começar a registrar a carteira.
        </p>
        <button type="button" class="btn" (click)="openCreate()">Nova corretora</button>
      </div>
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
            @for (custodian of service.custodians(); track custodian.id) {
              <tr>
                <td>{{ custodian.name }}</td>
                <td class="numeric">
                  <button type="button" class="btn link" (click)="openEdit(custodian)">
                    Editar
                  </button>
                  &nbsp;·&nbsp;
                  <button type="button" class="btn link" (click)="confirming.set(custodian)">
                    Excluir
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }

    @if (editing() !== null) {
      <app-modal
        [title]="editing()?.id ? 'Editar corretora' : 'Nova corretora'"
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
            <label for="name">Nome</label>
            <input id="name" type="text" formControlName="name" />
            @if (form.controls.name.touched && form.controls.name.invalid) {
              <app-field-errors [messages]="['Informe o nome da corretora.']" />
            }
            <app-field-errors [messages]="formError().fields['name'] ?? []" />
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
      <app-modal title="Excluir corretora" (dismiss)="confirming.set(null)">
        <p>
          Excluir <strong>{{ target.name }}</strong
          >? As operações e posições registradas nessa corretora deixam de aparecer nas telas da
          carteira.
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
        this.loadError.set('Não foi possível carregar os custodiantes.');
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
