import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { parseApiError } from '../../../core/http/api-errors';
import {
  CashFlowType,
  Category,
  CreateTransactionPayload,
  Transaction,
} from '../../../core/models/cash-flow.models';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import { ModalComponent } from '../../../shared/components/modal.component';
import { decimalValidator, toApiDecimal } from '../../../shared/format/decimal-input';
import { CategoriesService } from '../services/categories.service';
import { TransactionsService } from '../../../core/services/transactions.service';
import { describeTransactionError } from '../utils/transaction-errors';
import { monthOf } from '../../../shared/format/month';

/**
 * `create` lança do zero; `edit` altera uma parcela/transação isolada; `series`
 * altera a parcela indicada e as futuras da mesma série.
 */
export type TransactionFormMode = 'create' | 'edit' | 'series';

const TITLES: Record<TransactionFormMode, string> = {
  create: 'Novo lançamento',
  edit: 'Editar lançamento',
  series: 'Editar série de parcelas',
};

@Component({
  selector: 'app-transaction-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ModalComponent, FieldErrorsComponent],
  template: `
    <app-modal [title]="title()" (dismiss)="dismissed.emit()">
      <form [formGroup]="form" (ngSubmit)="submit()">
        @if (submitError()) {
          <div class="form-error" role="alert">{{ submitError() }}</div>
        }
        @if (apiError().general.length) {
          <div class="form-error" role="alert">
            @for (message of apiError().general; track message) {
              <p>{{ message }}</p>
            }
          </div>
        }

        @if (mode() === 'series') {
          <p class="notice">
            Altera esta parcela e as futuras da mesma série.
            <strong>Parcelas já pagas não são alteradas.</strong>
            Valor e vencimento não entram na edição em lote — cada parcela tem os seus.
          </p>
        }

        @if (mode() === 'create') {
          <div class="field">
            <label for="tx-type">Tipo</label>
            <select id="tx-type" formControlName="type" (change)="syncCategory()">
              <option value="EXPENSE">Despesa</option>
              <option value="INCOME">Receita</option>
            </select>
          </div>
        }

        <div class="field">
          <label for="tx-description">Descrição</label>
          <input id="tx-description" type="text" maxlength="160" formControlName="description" />
          @if (form.controls.description.touched && form.controls.description.invalid) {
            <app-field-errors [messages]="['Informe a descrição do lançamento.']" />
          }
          <app-field-errors [messages]="apiError().fields['description'] ?? []" />
        </div>

        <div class="field">
          <label for="tx-category">Categoria</label>
          <select id="tx-category" formControlName="categoryId">
            <option value="">Selecione…</option>
            @for (category of options(); track category.id) {
              <option [value]="category.id">{{ category.name }}</option>
            }
          </select>
          <span class="hint">
            Só aparecem categorias de {{ typeNoun() }} — a API recusa lançamento com categoria do
            outro tipo.
            <button type="button" class="btn link" (click)="quickCategory.set(true)">
              Cadastrar categoria
            </button>
          </span>
          @if (form.controls.categoryId.touched && form.controls.categoryId.invalid) {
            <app-field-errors [messages]="['Escolha uma categoria.']" />
          }
          <app-field-errors [messages]="apiError().fields['categoryId'] ?? []" />
        </div>

        @if (mode() !== 'series') {
          <div class="field">
            <label for="tx-amount">
              {{ installmentsOn() ? 'Valor total da compra' : 'Valor' }}
            </label>
            <input id="tx-amount" type="text" inputmode="decimal" formControlName="amount" />
            @if (installmentsOn()) {
              <span class="hint">
                É o total do plano, não o da parcela: a API divide em
                {{ form.controls.installmentTotal.value }} parcelas mensais e a última absorve o
                resíduo de arredondamento.
              </span>
            }
            @if (form.controls.amount.touched && form.controls.amount.errors; as errors) {
              <app-field-errors
                [messages]="[
                  errors['required']
                    ? 'Informe o valor.'
                    : 'Use apenas números, com vírgula ou ponto decimal.',
                ]"
              />
            }
            <app-field-errors [messages]="apiError().fields['amount'] ?? []" />
          </div>
        }

        @if (mode() === 'create') {
          <div class="field">
            <label for="tx-competence">Mês de competência</label>
            <input id="tx-competence" type="month" formControlName="competenceMonth" />
            <span class="hint">
              {{
                installmentsOn()
                  ? 'Mês da primeira parcela; as demais seguem nos meses seguintes.'
                  : 'Mês a que o lançamento pertence no fluxo de caixa.'
              }}
            </span>
            <app-field-errors [messages]="apiError().fields['competenceDate'] ?? []" />
          </div>
        }

        @if (mode() !== 'series') {
          <div class="field">
            <label for="tx-due">
              {{ installmentsOn() ? 'Vencimento da primeira parcela' : 'Vencimento' }}
            </label>
            <input id="tx-due" type="date" formControlName="dueDate" />
            @if (form.controls.dueDate.touched && form.controls.dueDate.invalid) {
              <app-field-errors [messages]="['Informe a data de vencimento.']" />
            }
            <app-field-errors [messages]="apiError().fields['dueDate'] ?? []" />
          </div>
        }

        @if (mode() === 'create') {
          <div class="field checkbox">
            <label>
              <input type="checkbox" [checked]="installmentsOn()" (change)="toggleInstallments()" />
              Parcelar
            </label>
          </div>

          @if (installmentsOn()) {
            <div class="field">
              <label for="tx-installments">Número de parcelas</label>
              <input
                id="tx-installments"
                type="number"
                min="2"
                max="360"
                formControlName="installmentTotal"
              />
              <span class="hint">
                A API cria uma transação por parcela, vinculadas entre si; a lista do mês mostra
                apenas a parcela daquele mês.
              </span>
              @if (
                form.controls.installmentTotal.touched && form.controls.installmentTotal.invalid
              ) {
                <app-field-errors [messages]="['Informe um número entre 2 e 360.']" />
              }
              <app-field-errors [messages]="apiError().fields['installmentTotal'] ?? []" />
            </div>
          }
        }

        <div class="field">
          <label for="tx-notes">Observação <span class="muted">(opcional)</span></label>
          <textarea id="tx-notes" rows="2" maxlength="500" formControlName="notes"></textarea>
        </div>

        <div class="form-actions">
          <button type="button" class="btn secondary" (click)="dismissed.emit()">Cancelar</button>
          <button type="submit" class="btn" [disabled]="saving()">
            {{ saving() ? 'Salvando…' : 'Salvar' }}
          </button>
        </div>
      </form>
    </app-modal>

    @if (quickCategory()) {
      <app-modal title="Nova categoria" (dismiss)="quickCategory.set(false)">
        <form [formGroup]="categoryForm" (ngSubmit)="createCategory()">
          @if (categoryError()) {
            <div class="form-error" role="alert">{{ categoryError() }}</div>
          }
          <div class="field">
            <label for="quick-category">Nome</label>
            <input id="quick-category" type="text" maxlength="80" formControlName="name" />
            <span class="hint">
              Será criada como categoria de {{ typeNoun() }}, para casar com este lançamento.
            </span>
          </div>
          <div class="form-actions">
            <button type="button" class="btn secondary" (click)="quickCategory.set(false)">
              Cancelar
            </button>
            <button type="submit" class="btn" [disabled]="categoryForm.invalid">Salvar</button>
          </div>
        </form>
      </app-modal>
    }
  `,
  styles: `
    .notice {
      margin: 0 0 1rem;
      padding: 0.75rem 1rem;
      border: 1px solid #fde68a;
      border-radius: 8px;
      background: #fffbeb;
      color: #78350f;
      font-size: 0.875rem;
    }
    .field.checkbox label {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-weight: 500;
    }
    .field.checkbox input {
      width: auto;
    }
  `,
})
export class TransactionFormComponent implements OnInit {
  readonly mode = input.required<TransactionFormMode>();
  /** Alvo da edição; ignorado em `create`. */
  readonly transaction = input<Transaction | null>(null);
  /** Mês exibido na lista, usado como competência padrão do lançamento novo. */
  readonly month = input.required<string>();

  readonly saved = output<void>();
  readonly dismissed = output<void>();

  private readonly builder = inject(FormBuilder);
  private readonly transactions = inject(TransactionsService);
  private readonly categories = inject(CategoriesService);

  protected readonly form = this.builder.nonNullable.group({
    type: ['EXPENSE' as CashFlowType],
    description: ['', [Validators.required]],
    categoryId: ['', [Validators.required]],
    amount: ['', [Validators.required, decimalValidator]],
    competenceMonth: [''],
    dueDate: ['', [Validators.required]],
    installmentTotal: [2, [Validators.required, Validators.min(2), Validators.max(360)]],
    notes: [''],
  });

  protected readonly categoryForm = this.builder.nonNullable.group({
    name: ['', [Validators.required]],
  });

  protected readonly saving = signal(false);
  protected readonly submitError = signal('');
  protected readonly apiError = signal(parseApiError(null));
  protected readonly quickCategory = signal(false);
  protected readonly categoryError = signal('');
  protected readonly installmentsOn = signal(false);

  protected readonly title = computed(() => TITLES[this.mode()]);

  /**
   * Tipo efetivo do lançamento: no modo `create` é o que está no formulário; na
   * edição é o da transação, que a API não deixa mudar.
   */
  private readonly typeSignal = signal<CashFlowType>('EXPENSE');
  protected readonly typeNoun = computed(() =>
    this.typeSignal() === 'INCOME' ? 'receita' : 'despesa',
  );
  protected readonly options = computed<Category[]>(() =>
    this.typeSignal() === 'INCOME' ? this.categories.incomes() : this.categories.expenses(),
  );

  ngOnInit(): void {
    this.categories.ensureLoaded();
    const target = this.transaction();

    if (this.mode() === 'create') {
      this.form.patchValue({
        competenceMonth: this.month(),
        dueDate: this.defaultDueDate(),
      });
      this.form.controls.installmentTotal.disable();
      return;
    }

    if (!target) return;
    this.typeSignal.set(target.type);
    this.form.patchValue({
      type: target.type,
      description: target.description,
      categoryId: target.categoryId ?? '',
      amount: target.amount,
      competenceMonth: monthOf(target.competenceDate),
      dueDate: target.dueDate.slice(0, 10),
      notes: target.notes ?? '',
    });
    this.form.controls.installmentTotal.disable();

    // Campos que a API não aceita no modo: fora do formulário, não só escondidos.
    if (this.mode() === 'series') {
      this.form.controls.amount.disable();
      this.form.controls.dueDate.disable();
    }
    this.form.controls.type.disable();
    this.form.controls.competenceMonth.disable();
  }

  /** Trocar o tipo invalida a categoria escolhida, que é do tipo anterior. */
  protected syncCategory(): void {
    this.typeSignal.set(this.form.controls.type.value);
    this.form.controls.categoryId.setValue('');
  }

  protected toggleInstallments(): void {
    const next = !this.installmentsOn();
    this.installmentsOn.set(next);
    if (next) {
      this.form.controls.installmentTotal.enable();
    } else {
      this.form.controls.installmentTotal.disable();
    }
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    this.submitError.set('');
    this.apiError.set(parseApiError(null));
    if (this.form.invalid || this.saving()) return;

    this.saving.set(true);
    this.request().subscribe({
      next: () => {
        this.saving.set(false);
        this.saved.emit();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.submitError.set(
          describeTransactionError(error, 'Não foi possível salvar o lançamento.'),
        );
        // Só os erros por campo: o resto já está resumido em `submitError`, e
        // repetir a frase crua embaixo mostraria a mesma recusa duas vezes.
        const { fields } = parseApiError(error, [
          'description',
          'categoryId',
          'amount',
          'competenceDate',
          'dueDate',
          'installmentTotal',
        ]);
        this.apiError.set({ fields, general: [] });
      },
    });
  }

  /** Cada modo fala com um endpoint diferente; o retorno só é usado como sinal. */
  private request(): Observable<unknown> {
    const value = this.form.getRawValue();
    const notes = value.notes.trim();
    const target = this.transaction();

    if (this.mode() === 'series') {
      return this.transactions.updateSeries(target!.id, {
        description: value.description,
        categoryId: value.categoryId,
        notes,
      });
    }

    if (this.mode() === 'edit') {
      return this.transactions.update(target!.id, {
        description: value.description,
        categoryId: value.categoryId,
        amount: toApiDecimal(value.amount),
        dueDate: value.dueDate,
        notes,
      });
    }

    const payload: CreateTransactionPayload = {
      type: value.type,
      description: value.description,
      categoryId: value.categoryId,
      amount: toApiDecimal(value.amount),
      competenceDate: `${value.competenceMonth}-01`,
      dueDate: value.dueDate,
    };
    if (this.installmentsOn()) payload.installmentTotal = Number(value.installmentTotal);
    if (notes) payload.notes = notes;
    return this.transactions.create(payload);
  }

  protected createCategory(): void {
    if (this.categoryForm.invalid) return;
    this.categoryError.set('');
    this.categories
      .create({ name: this.categoryForm.getRawValue().name, type: this.typeSignal() })
      .subscribe({
        next: (created) => {
          this.form.controls.categoryId.setValue(created.id);
          this.categoryForm.reset({ name: '' });
          this.quickCategory.set(false);
        },
        error: (error: unknown) =>
          this.categoryError.set(
            describeTransactionError(error, 'Não foi possível cadastrar a categoria.'),
          ),
      });
  }

  /**
   * Vencimento sugerido: hoje quando o mês exibido é o corrente, dia 1 do mês
   * exibido caso contrário — sempre dentro do mês que o usuário está olhando.
   */
  private defaultDueDate(): string {
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    return monthOf(iso) === this.month() ? iso : `${this.month()}-01`;
  }
}
