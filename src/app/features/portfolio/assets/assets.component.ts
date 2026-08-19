import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Asset, AssetClass } from '../../../core/models/portfolio.models';
import { parseApiError } from '../../../core/http/api-errors';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import { CardComponent } from '../../../shared/components/card.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state.component';
import { SkeletonComponent } from '../../../shared/components/skeleton.component';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { DataTableDirective } from '../../../shared/directives/data-table.directive';
import { BadgeDirective } from '../../../shared/directives/badge.directive';
import { assetClassTone } from '../asset-class-tone';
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
  imports: [
    ReactiveFormsModule,
    ModalComponent,
    FieldErrorsComponent,
    CardComponent,
    EmptyStateComponent,
    SkeletonComponent,
    BadgeDirective,
    ButtonDirective,
    DataTableDirective,
  ],
  templateUrl: './assets.component.html',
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

  /** Tom categórico do selo — ver `asset-class-tone.ts`. */
  protected readonly classTone = assetClassTone;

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
