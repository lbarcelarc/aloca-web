import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { parseApiError } from '../../core/http/api-errors';
import { IndexType, PaperType } from '../../core/models/fixed-income.models';
import { CustodiansService } from '../../core/services/custodians.service';
import { WalletsService } from '../../core/services/wallets.service';
import { FieldErrorsComponent } from '../../shared/components/field-errors.component';
import { ModalComponent } from '../../shared/components/modal.component';
import { decimalValidator, toApiDecimal } from '../../shared/format/decimal-input';
import { FixedIncomeService } from './services/fixed-income.service';

const PAPER_TYPES: ReadonlyArray<{ value: PaperType; label: string }> = [
  { value: 'CDB', label: 'CDB — Certificado de Depósito Bancário' },
  { value: 'LCI', label: 'LCI — Letra de Crédito Imobiliário (isenta de IR)' },
  { value: 'LCA', label: 'LCA — Letra de Crédito do Agronegócio (isenta de IR)' },
];

const INDEX_TYPES: ReadonlyArray<{ value: IndexType; label: string }> = [
  { value: 'CDI', label: 'CDI' },
  { value: 'IPCA', label: 'IPCA' },
  { value: 'PREFIXADO', label: 'Prefixado' },
];

/**
 * Cadastro de aplicação. Não existe edição na API — uma aplicação é criada,
 * eventualmente resgatada, e só pode ser excluída enquanto está ativa.
 */
@Component({
  selector: 'app-application-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ModalComponent, FieldErrorsComponent],
  template: `
    <app-modal title="Nova aplicação" (dismiss)="dismissed.emit()">
      <form [formGroup]="form" (ngSubmit)="submit()">
        @if (error().general.length) {
          <div class="form-error" role="alert">
            @for (message of error().general; track message) {
              <p>{{ message }}</p>
            }
          </div>
        }

        <div class="field">
          <label for="fi-paper">Papel</label>
          <select id="fi-paper" formControlName="paperType">
            @for (option of paperTypes; track option.value) {
              <option [value]="option.value">{{ option.label }}</option>
            }
          </select>
          <app-field-errors [messages]="error().fields['paperType'] ?? []" />
        </div>

        <div class="field">
          <label for="fi-custodian">Custodiante</label>
          <select id="fi-custodian" formControlName="custodianId">
            <option value="">Selecione…</option>
            @for (custodian of custodians.custodians(); track custodian.id) {
              <option [value]="custodian.id">{{ custodian.name }}</option>
            }
          </select>
          <span class="hint">
            Onde o papel está guardado — o mesmo cadastro usado pela carteira.
            <button type="button" class="btn link" (click)="quickCustodian.set(true)">
              Cadastrar corretora
            </button>
          </span>
          @if (form.controls.custodianId.touched && form.controls.custodianId.invalid) {
            <app-field-errors [messages]="['Escolha o custodiante.']" />
          }
          <app-field-errors [messages]="error().fields['custodianId'] ?? []" />
        </div>

        <div class="field">
          <label for="fi-principal">Valor aplicado</label>
          <input id="fi-principal" type="text" inputmode="decimal" formControlName="principal" />
          @if (form.controls.principal.touched && form.controls.principal.errors; as errors) {
            <app-field-errors
              [messages]="[
                errors['required']
                  ? 'Informe o valor aplicado.'
                  : 'Use apenas números, com vírgula ou ponto decimal.',
              ]"
            />
          }
          <app-field-errors [messages]="error().fields['principal'] ?? []" />
        </div>

        <div class="field">
          <label for="fi-date">Data da aplicação</label>
          <input id="fi-date" type="date" formControlName="applicationDate" />
          @if (form.controls.applicationDate.touched && form.controls.applicationDate.invalid) {
            <app-field-errors [messages]="['Informe a data da aplicação.']" />
          }
          <app-field-errors [messages]="error().fields['applicationDate'] ?? []" />
        </div>

        <div class="field">
          <label for="fi-index">Indexador</label>
          <select id="fi-index" formControlName="indexType">
            @for (option of indexTypes; track option.value) {
              <option [value]="option.value">{{ option.label }}</option>
            }
          </select>
          <app-field-errors [messages]="error().fields['indexType'] ?? []" />
        </div>

        <div class="field">
          <label for="fi-rate">Taxa efetiva anual contratada (% a.a.)</label>
          <input id="fi-rate" type="text" inputmode="decimal" formControlName="contractedRate" />
          <!-- A API não busca CDI nem IPCA de fonte externa nesta versão: quem
               resolve a taxa é o usuário, e a tela precisa dizer isso. -->
          <span class="hint">
            Informe a taxa já resolvida em % ao ano. O sistema não consulta CDI nem IPCA em nenhuma
            fonte externa — para papéis indexados, converta antes (ex.: 110% do CDI ≈ 13,2), e não
            digite o percentual do indexador.
          </span>
          @if (
            form.controls.contractedRate.touched && form.controls.contractedRate.errors;
            as errors
          ) {
            <app-field-errors
              [messages]="[
                errors['required']
                  ? 'Informe a taxa contratada.'
                  : 'Use apenas números, com vírgula ou ponto decimal.',
              ]"
            />
          }
          <app-field-errors [messages]="error().fields['contractedRate'] ?? []" />
        </div>

        <div class="field">
          <label for="fi-wallet">Carteira</label>
          <select id="fi-wallet" formControlName="walletId">
            @for (wallet of wallets.wallets(); track wallet.id) {
              <option [value]="wallet.id">{{ wallet.name }}</option>
            }
          </select>
          <!-- A API define a carteira da aplicação na criação e não oferece
               nenhuma forma de reatribuí-la depois (ver CLAUDE.md, pendências
               de backend). O aviso evita uma escolha irreversível às cegas. -->
          <span class="hint">
            Separa o patrimônio por intenção — não muda onde o papel está guardado.
            <strong>Esta escolha não poderá ser alterada depois:</strong> a API não permite mover
            uma aplicação de renda fixa entre carteiras.
          </span>
          <app-field-errors [messages]="error().fields['walletId'] ?? []" />
        </div>

        <div class="form-actions">
          <button type="button" class="btn secondary" (click)="dismissed.emit()">Cancelar</button>
          <button type="submit" class="btn" [disabled]="saving()">
            {{ saving() ? 'Salvando…' : 'Salvar' }}
          </button>
        </div>
      </form>
    </app-modal>

    @if (quickCustodian()) {
      <app-modal title="Nova corretora" (dismiss)="quickCustodian.set(false)">
        <form [formGroup]="custodianForm" (ngSubmit)="createCustodian()">
          @if (custodianError()) {
            <div class="form-error" role="alert">{{ custodianError() }}</div>
          }
          <div class="field">
            <label for="fi-quick-custodian">Nome</label>
            <input id="fi-quick-custodian" type="text" formControlName="name" />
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
  `,
  styles: `
    .note {
      margin: 0 0 0.5rem;
      font-size: 0.8125rem;
    }
  `,
})
export class ApplicationFormComponent {
  readonly saved = output<void>();
  readonly dismissed = output<void>();

  private readonly builder = inject(FormBuilder);
  private readonly service = inject(FixedIncomeService);
  protected readonly custodians = inject(CustodiansService);
  protected readonly wallets = inject(WalletsService);

  protected readonly paperTypes = PAPER_TYPES;
  protected readonly indexTypes = INDEX_TYPES;

  protected readonly form = this.builder.nonNullable.group({
    paperType: ['CDB' as PaperType, [Validators.required]],
    custodianId: ['', [Validators.required]],
    principal: ['', [Validators.required, decimalValidator]],
    applicationDate: [today(), [Validators.required]],
    indexType: ['CDI' as IndexType, [Validators.required]],
    contractedRate: ['', [Validators.required, decimalValidator]],
    walletId: [''],
  });

  protected readonly custodianForm = this.builder.nonNullable.group({
    name: ['', [Validators.required]],
  });

  protected readonly saving = signal(false);
  protected readonly error = signal(parseApiError(null));
  protected readonly quickCustodian = signal(false);
  protected readonly custodianError = signal('');

  constructor() {
    this.custodians.ensureLoaded();
    // A Principal vem primeiro na resposta da API e vira o padrão do campo —
    // o mesmo destino que a API usaria se `walletId` fosse omitido.
    this.wallets.list().subscribe({
      next: (wallets) => {
        if (!this.form.controls.walletId.value && wallets.length > 0) {
          this.form.controls.walletId.setValue(wallets[0].id);
        }
      },
      error: () => undefined,
    });
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    this.error.set(parseApiError(null));
    if (this.form.invalid || this.saving()) return;

    const value = this.form.getRawValue();
    this.saving.set(true);
    this.service
      .create({
        custodianId: value.custodianId,
        paperType: value.paperType,
        indexType: value.indexType,
        contractedRate: toApiDecimal(value.contractedRate),
        principal: toApiDecimal(value.principal),
        applicationDate: value.applicationDate,
        ...(value.walletId ? { walletId: value.walletId } : {}),
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.saved.emit();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(
            parseApiError(error, [
              'custodianId',
              'paperType',
              'indexType',
              'contractedRate',
              'principal',
              'applicationDate',
              'walletId',
            ]),
          );
        },
      });
  }

  protected createCustodian(): void {
    if (this.custodianForm.invalid) return;
    this.custodianError.set('');
    this.custodians.create(this.custodianForm.getRawValue().name).subscribe({
      next: (created) => {
        this.form.controls.custodianId.setValue(created.id);
        this.custodianForm.reset({ name: '' });
        this.quickCustodian.set(false);
      },
      error: () => this.custodianError.set('Não foi possível cadastrar a corretora.'),
    });
  }
}

/** Data de hoje em `YYYY-MM-DD`, no fuso local. */
export function today(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
