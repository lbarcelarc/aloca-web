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
import { ButtonDirective } from '../../shared/directives/button.directive';
import { TermComponent } from '../../shared/components/term.component';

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
  imports: [
    TermComponent,
    ReactiveFormsModule,
    ModalComponent,
    FieldErrorsComponent,
    ButtonDirective,
  ],
  templateUrl: './application-form.component.html',
  styleUrl: './application-form.component.scss',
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
