import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CreateOperationPayload, OperationType } from '../../../core/models/portfolio.models';
import { parseApiError } from '../../../core/http/api-errors';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import { ModalComponent } from '../../../shared/components/modal.component';
import { ASSET_CLASSES } from '../assets/assets.component';
import { AssetsService } from '../../../core/services/assets.service';
import { CustodiansService } from '../../../core/services/custodians.service';
import { OperationsService } from '../services/operations.service';
import { describeOperationError } from '../utils/operation-errors';
import { decimalValidator, toApiDecimal } from '../../../shared/format/decimal-input';
import {
  OPERATION_FIELDS,
  OPERATION_TYPES,
  OPERATION_TYPE_HINTS,
  OperationFieldSpec,
} from './operation-fields';

@Component({
  selector: 'app-operation-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ModalComponent, FieldErrorsComponent],
  template: `
    <header class="page-header">
      <h1>Registrar operação</h1>
      <a class="btn secondary" routerLink="/portfolio/operations">Voltar</a>
    </header>

    <form class="card" [formGroup]="form" (ngSubmit)="submit()">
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

      <div class="field">
        <label for="type">Tipo de operação</label>
        <select id="type" formControlName="type" (change)="syncFields()">
          @for (option of types; track option.value) {
            <option [value]="option.value">{{ option.label }}</option>
          }
        </select>
        @if (typeHint()) {
          <span class="hint">{{ typeHint() }}</span>
        }
      </div>

      <div class="field">
        <label for="assetId">Ativo</label>
        <select id="assetId" formControlName="assetId">
          <option value="">Selecione…</option>
          @for (asset of assets.assets(); track asset.id) {
            <option [value]="asset.id">{{ asset.ticker }} — {{ asset.name }}</option>
          }
        </select>
        <span class="hint">
          Não está na lista?
          <button type="button" class="btn link" (click)="quickAsset.set(true)">
            Cadastrar ativo
          </button>
        </span>
        <app-field-errors [messages]="apiError().fields['assetId'] ?? []" />
      </div>

      <div class="field">
        <label for="custodianId">Custodiante</label>
        <select id="custodianId" formControlName="custodianId">
          <option value="">Selecione…</option>
          @for (custodian of custodians.custodians(); track custodian.id) {
            <option [value]="custodian.id">{{ custodian.name }}</option>
          }
        </select>
        <span class="hint">
          Não está na lista?
          <button type="button" class="btn link" (click)="quickCustodian.set(true)">
            Cadastrar corretora
          </button>
        </span>
        <app-field-errors [messages]="apiError().fields['custodianId'] ?? []" />
      </div>

      <div class="field">
        <label for="operationDate">Data</label>
        <input id="operationDate" type="date" formControlName="operationDate" />
        <app-field-errors [messages]="apiError().fields['operationDate'] ?? []" />
      </div>

      <!-- Campos específicos do tipo: entram e saem do formulário conforme
           OPERATION_FIELDS, em vez de ficarem escondidos no template. -->
      @for (field of fields(); track field.name) {
        <div class="field">
          <label [for]="field.name">
            {{ field.label }}
            @if (!field.required) {
              <span class="muted">(opcional)</span>
            }
          </label>
          <input [id]="field.name" type="text" inputmode="decimal" [formControlName]="field.name" />
          @if (field.hint) {
            <span class="hint">{{ field.hint }}</span>
          }
          @if (control(field.name)?.touched && control(field.name)?.errors) {
            <app-field-errors [messages]="[messageFor(field)]" />
          }
          <app-field-errors [messages]="apiError().fields[field.name] ?? []" />
        </div>
      }

      <div class="field">
        <label for="notes">Observação <span class="muted">(opcional)</span></label>
        <textarea id="notes" rows="2" formControlName="notes"></textarea>
      </div>

      <div class="form-actions">
        <a class="btn secondary" routerLink="/portfolio/operations">Cancelar</a>
        <button type="submit" class="btn" [disabled]="saving()">
          {{ saving() ? 'Registrando…' : 'Registrar' }}
        </button>
      </div>
    </form>

    @if (quickCustodian()) {
      <app-modal title="Nova corretora" (dismiss)="quickCustodian.set(false)">
        <form [formGroup]="custodianForm" (ngSubmit)="createCustodian()">
          <div class="field">
            <label for="quick-custodian">Nome</label>
            <input id="quick-custodian" type="text" formControlName="name" />
          </div>
          <div class="form-actions">
            <button type="button" class="btn secondary" (click)="quickCustodian.set(false)">
              Cancelar
            </button>
            <button type="submit" class="btn" [disabled]="custodianForm.invalid">Salvar</button>
          </div>
        </form>
      </app-modal>
    }

    @if (quickAsset()) {
      <app-modal title="Novo ativo" (dismiss)="quickAsset.set(false)">
        <form [formGroup]="assetForm" (ngSubmit)="createAsset()">
          <div class="field">
            <label for="quick-ticker">Ticker</label>
            <input id="quick-ticker" type="text" formControlName="ticker" />
          </div>
          <div class="field">
            <label for="quick-name">Nome</label>
            <input id="quick-name" type="text" formControlName="name" />
          </div>
          <div class="field">
            <label for="quick-class">Classe</label>
            <select id="quick-class" formControlName="class">
              @for (option of assetClasses; track option.value) {
                <option [value]="option.value">{{ option.label }}</option>
              }
            </select>
            <span class="hint">Ticker e classe não podem ser alterados depois.</span>
          </div>
          <div class="field">
            <label for="quick-currency">Moeda</label>
            <input id="quick-currency" type="text" maxlength="3" formControlName="currency" />
          </div>
          <div class="form-actions">
            <button type="button" class="btn secondary" (click)="quickAsset.set(false)">
              Cancelar
            </button>
            <button type="submit" class="btn" [disabled]="assetForm.invalid">Salvar</button>
          </div>
        </form>
      </app-modal>
    }
  `,
  styles: `
    .card {
      max-width: 34rem;
      padding: 1.5rem;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      background: #fff;
    }
    a.btn {
      display: inline-block;
      text-decoration: none;
    }
  `,
})
export class OperationFormComponent {
  private readonly builder = inject(FormBuilder);
  private readonly operations = inject(OperationsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly assets = inject(AssetsService);
  protected readonly custodians = inject(CustodiansService);
  protected readonly types = OPERATION_TYPES;
  protected readonly assetClasses = ASSET_CLASSES;

  protected readonly form = this.builder.nonNullable.group({
    type: ['BUY' as OperationType, [Validators.required]],
    assetId: ['', [Validators.required]],
    custodianId: ['', [Validators.required]],
    operationDate: ['', [Validators.required]],
    notes: [''],
  });

  protected readonly custodianForm = this.builder.nonNullable.group({
    name: ['', [Validators.required]],
  });

  protected readonly assetForm = this.builder.nonNullable.group({
    ticker: ['', [Validators.required]],
    name: ['', [Validators.required]],
    class: ['ACAO', [Validators.required]],
    currency: ['BRL', [Validators.required]],
  });

  private readonly typeSignal = signal<OperationType>('BUY');
  protected readonly fields = computed(() => OPERATION_FIELDS[this.typeSignal()]);
  protected readonly typeHint = computed(() => OPERATION_TYPE_HINTS[this.typeSignal()] ?? '');

  protected readonly saving = signal(false);
  protected readonly submitError = signal('');
  protected readonly apiError = signal(parseApiError(null));
  protected readonly quickCustodian = signal(false);
  protected readonly quickAsset = signal(false);

  constructor() {
    this.assets.list().subscribe({ error: () => undefined });
    this.custodians.list().subscribe({ error: () => undefined });

    // Pré-preenchimento vindo da tela de posições ("vender" numa linha).
    const params = this.route.snapshot.queryParamMap;
    this.form.patchValue({
      type: (params.get('type') as OperationType) ?? 'BUY',
      assetId: params.get('assetId') ?? '',
      custodianId: params.get('custodianId') ?? '',
      operationDate: new Date().toISOString().slice(0, 10),
    });
    this.syncFields();
  }

  protected control(name: string): FormControl | null {
    return this.form.get(name) as FormControl | null;
  }

  protected messageFor(field: OperationFieldSpec): string {
    const errors = this.control(field.name)?.errors ?? {};
    if (errors['required']) return 'Campo obrigatório.';
    if (errors['decimal']) return 'Use apenas números, com vírgula ou ponto decimal.';
    return 'Valor inválido.';
  }

  /**
   * Reconstrói os controles específicos do tipo escolhido. Campos que não
   * pertencem ao tipo saem do formulário — assim não validam invisivelmente
   * nem entram no payload.
   */
  protected syncFields(): void {
    const type = this.form.controls.type.value;
    this.typeSignal.set(type);

    const permitidos = new Set(OPERATION_FIELDS[type].map((field) => field.name));
    for (const name of Object.keys(this.form.controls)) {
      const fixo = ['type', 'assetId', 'custodianId', 'operationDate', 'notes'];
      if (!fixo.includes(name) && !permitidos.has(name as OperationFieldSpec['name'])) {
        this.form.removeControl(name as never);
      }
    }

    for (const field of OPERATION_FIELDS[type]) {
      if (this.form.get(field.name)) continue;
      const validators = field.required
        ? [Validators.required, decimalValidator]
        : [decimalValidator];
      const control = this.builder.nonNullable.control('', validators);
      this.form.addControl(field.name as never, control as never);
      // Campo recém-adicionado não pode nascer marcado como tocado: trocar o
      // tipo mostraria "campo obrigatório" antes de o usuário chegar nele.
      control.markAsUntouched();
      control.markAsPristine();
    }
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    this.submitError.set('');
    this.apiError.set(parseApiError(null));
    if (this.form.invalid || this.saving()) return;

    this.saving.set(true);
    this.operations.create(this.buildPayload()).subscribe({
      next: () => {
        this.saving.set(false);
        void this.router.navigate(['/portfolio']);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const asset = this.assets.assets().find((a) => a.id === this.form.controls.assetId.value);
        const custodian = this.custodians
          .custodians()
          .find((c) => c.id === this.form.controls.custodianId.value);
        this.submitError.set(
          describeOperationError(error, {
            ticker: asset?.ticker,
            custodian: custodian?.name,
          }),
        );
        // Só os erros por campo entram aqui: o que não casa com um campo já
        // está resumido em `submitError` (que cai na mensagem da API quando
        // não sabe traduzir). Sem isso, a recusa aparece duas vezes — a versão
        // explicada e a crua logo abaixo.
        const { fields } = parseApiError(error, this.payloadFieldNames());
        this.apiError.set({ fields, general: [] });
      },
    });
  }

  /** Só os campos ativos entram no payload. */
  private buildPayload(): CreateOperationPayload {
    const base = this.form.getRawValue() as Record<string, string>;
    const payload: CreateOperationPayload = {
      type: base['type'] as OperationType,
      assetId: base['assetId'],
      custodianId: base['custodianId'],
      operationDate: base['operationDate'],
    };
    if (base['notes']?.trim()) payload.notes = base['notes'].trim();

    for (const field of OPERATION_FIELDS[this.typeSignal()]) {
      const raw = (base[field.name] ?? '').trim();
      if (!raw) continue;
      if (field.kind === 'ratio') {
        // Único par numérico do contrato; o resto vai como string.
        (payload[field.name] as unknown) = Number(toApiDecimal(raw));
      } else {
        (payload[field.name] as unknown) = toApiDecimal(raw);
      }
    }
    return payload;
  }

  private payloadFieldNames(): string[] {
    return [
      'assetId',
      'custodianId',
      'operationDate',
      ...OPERATION_FIELDS[this.typeSignal()].map((field) => field.name),
    ];
  }

  protected createCustodian(): void {
    if (this.custodianForm.invalid) return;
    this.custodians.create(this.custodianForm.getRawValue().name).subscribe({
      next: (created) => {
        this.form.controls.custodianId.setValue(created.id);
        this.custodianForm.reset({ name: '' });
        this.quickCustodian.set(false);
      },
      error: () => this.submitError.set('Não foi possível cadastrar a corretora.'),
    });
  }

  protected createAsset(): void {
    if (this.assetForm.invalid) return;
    const value = this.assetForm.getRawValue();
    this.assets
      .create({
        ticker: value.ticker,
        name: value.name,
        class: value.class as 'ACAO' | 'BDR' | 'CRIPTO',
        currency: value.currency,
      })
      .subscribe({
        next: (created) => {
          this.form.controls.assetId.setValue(created.id);
          this.assetForm.reset({ ticker: '', name: '', class: 'ACAO', currency: 'BRL' });
          this.quickAsset.set(false);
        },
        error: () => this.submitError.set('Não foi possível cadastrar o ativo.'),
      });
  }
}
