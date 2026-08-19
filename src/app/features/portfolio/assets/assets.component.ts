import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Asset, AssetClass } from '../../../core/models/portfolio.models';
import { parseApiError } from '../../../core/http/api-errors';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import { ModalComponent } from '../../../shared/components/modal.component';
import { AssetsService } from '../../../core/services/assets.service';

/** Renda fixa tem feature própria (aplicação, resgate, simulação) e fica fora daqui. */
export const ASSET_CLASSES: { value: AssetClass; label: string }[] = [
  { value: 'ACAO', label: 'Ação' },
  { value: 'BDR', label: 'BDR' },
  { value: 'CRIPTO', label: 'Cripto' },
];

export const ASSET_CLASS_LABELS: Record<string, string> = {
  ACAO: 'Ação',
  BDR: 'BDR',
  CRIPTO: 'Cripto',
  RENDA_FIXA: 'Renda fixa',
};

@Component({
  selector: 'app-assets',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ModalComponent, FieldErrorsComponent],
  template: `
    <header class="page-header">
      <h1>Ativos</h1>
      <button type="button" class="btn" (click)="openCreate()">Novo ativo</button>
    </header>

    @if (loadError()) {
      <p class="form-error" role="alert">{{ loadError() }}</p>
    }

    @if (loading()) {
      <p class="muted">Carregando…</p>
    } @else if (service.assets().length === 0) {
      <div class="empty-state">
        <h2>Nenhum ativo cadastrado</h2>
        <p>
          Cadastre os ativos que você tem em carteira — ação, BDR ou cripto. O ticker e a classe não
          podem ser alterados depois, então confira antes de salvar.
        </p>
        <button type="button" class="btn" (click)="openCreate()">Novo ativo</button>
      </div>
    } @else {
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Ticker</th>
              <th>Nome</th>
              <th>Classe</th>
              <th>Moeda</th>
              <th class="numeric">Ações</th>
            </tr>
          </thead>
          <tbody>
            @for (asset of service.assets(); track asset.id) {
              <tr>
                <td>
                  <strong>{{ asset.ticker }}</strong>
                </td>
                <td>{{ asset.name }}</td>
                <td>
                  <span class="badge">{{ classLabel(asset.class) }}</span>
                </td>
                <td>{{ asset.currency }}</td>
                <td class="numeric">
                  <button type="button" class="btn link" (click)="openEdit(asset)">Editar</button>
                  &nbsp;·&nbsp;
                  <button type="button" class="btn link" (click)="confirming.set(asset)">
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
      <app-modal [title]="isEdit() ? 'Editar ativo' : 'Novo ativo'" (dismiss)="closeForm()">
        <form [formGroup]="form" (ngSubmit)="save()">
          @if (formError().general.length) {
            <div class="form-error" role="alert">
              @for (message of formError().general; track message) {
                <p>{{ message }}</p>
              }
            </div>
          }

          <div class="field">
            <label for="ticker">Ticker</label>
            <input id="ticker" type="text" formControlName="ticker" />
            @if (isEdit()) {
              <span class="hint">
                O ticker não pode ser alterado depois da criação — a API só aceita mudar nome e
                moeda.
              </span>
            }
            <app-field-errors [messages]="formError().fields['ticker'] ?? []" />
          </div>

          <div class="field">
            <label for="name">Nome</label>
            <input id="name" type="text" formControlName="name" />
            <app-field-errors [messages]="formError().fields['name'] ?? []" />
          </div>

          <div class="field">
            <label for="class">Classe</label>
            <select id="class" formControlName="class">
              @for (option of classes; track option.value) {
                <option [value]="option.value">{{ option.label }}</option>
              }
            </select>
            @if (isEdit()) {
              <span class="hint"
                >A classe também é imutável — ela define a regra fiscal do ativo.</span
              >
            }
            <app-field-errors [messages]="formError().fields['class'] ?? []" />
          </div>

          <div class="field">
            <label for="currency">Moeda</label>
            <input id="currency" type="text" maxlength="3" formControlName="currency" />
            <app-field-errors [messages]="formError().fields['currency'] ?? []" />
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
      <app-modal title="Excluir ativo" (dismiss)="confirming.set(null)">
        <p>
          Excluir <strong>{{ target.ticker }}</strong
          >? As operações e posições desse ativo deixam de aparecer nas telas da carteira.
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
export class AssetsComponent {
  protected readonly service = inject(AssetsService);
  protected readonly classes = ASSET_CLASSES;

  protected readonly form = inject(FormBuilder).nonNullable.group({
    ticker: ['', [Validators.required]],
    name: ['', [Validators.required]],
    class: ['ACAO' as AssetClass, [Validators.required]],
    currency: ['BRL', [Validators.required]],
  });

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly loadError = signal('');
  protected readonly editing = signal<Asset | null | undefined>(undefined);
  protected readonly confirming = signal<Asset | null>(null);
  protected readonly formError = signal(parseApiError(null));

  constructor() {
    this.service.list().subscribe({
      next: () => this.loading.set(false),
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível carregar os ativos.');
      },
    });
  }

  protected isEdit(): boolean {
    return !!this.editing();
  }

  protected classLabel(value: string): string {
    return ASSET_CLASS_LABELS[value] ?? value;
  }

  protected openCreate(): void {
    this.form.reset({ ticker: '', name: '', class: 'ACAO', currency: 'BRL' });
    this.form.controls.ticker.enable();
    this.form.controls.class.enable();
    this.formError.set(parseApiError(null));
    this.editing.set(null);
  }

  protected openEdit(asset: Asset): void {
    this.form.reset({
      ticker: asset.ticker,
      name: asset.name,
      class: asset.class,
      currency: asset.currency,
    });
    // Desabilitados porque a API recusa alterá-los: melhor mostrar o valor e
    // explicar do que oferecer um campo cuja edição seria descartada.
    this.form.controls.ticker.disable();
    this.form.controls.class.disable();
    this.formError.set(parseApiError(null));
    this.editing.set(asset);
  }

  protected closeForm(): void {
    this.editing.set(undefined);
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;

    const value = this.form.getRawValue();
    const target = this.editing();
    const request = target
      ? this.service.update(target.id, { name: value.name, currency: value.currency })
      : this.service.create(value);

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

  protected remove(asset: Asset): void {
    this.saving.set(true);
    this.service.remove(asset.id).subscribe({
      next: () => {
        this.saving.set(false);
        this.confirming.set(null);
      },
      error: () => {
        this.saving.set(false);
        this.confirming.set(null);
        this.loadError.set('Não foi possível excluir o ativo.');
      },
    });
  }

  private describe(error: unknown) {
    if (error instanceof HttpErrorResponse && error.status === 409) {
      return {
        fields: { ticker: ['Já existe um ativo com esse ticker nessa classe.'] },
        general: [],
      };
    }
    return parseApiError(error, ['ticker', 'name', 'class', 'currency']);
  }
}
