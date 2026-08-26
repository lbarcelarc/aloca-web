import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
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
import {
  ASSET_CLASSES,
  ASSET_CLASS_LABELS,
  assetClassTone,
} from '../../../shared/format/asset-class';
import { ModalComponent } from '../../../shared/components/modal.component';
import { AssetsService } from '../../../core/services/assets.service';
import { ControlA11yDirective } from '../../../shared/a11y/control-a11y.directive';
import { FormA11yDirective } from '../../../shared/a11y/form-a11y.directive';

/** Renda fixa tem feature própria (aplicação, resgate, simulação) e fica fora daqui. */
@Component({
  selector: 'app-assets',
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
  /**
   * TRÊS ESTADOS, e é por isso que o template não os compara na mão:
   * `undefined` é fechado, `null` é criando e um `Asset` é editando — o
   * `null` existe para `isEdit()` separar criar de editar.
   *
   * O template chegou a testar `editing() !== null`, que é a condição certa
   * das telas IRMÃS (categorias, corretoras), onde o sinal tem dois estados e
   * `null` é fechado. Aqui isso invertia tudo: com `undefined` na carga, a
   * comparação dava verdadeiro e o modal ABRIA sozinho ao entrar na tela; e
   * fechar, que devolve `undefined`, não mudava nada — Cancelar e X ficavam
   * inertes. Abrir "Novo ativo" (`null`) era o único caminho que o fechava.
   *
   * O estado de abertura passa a ter nome. Comparar sentinela em template é o
   * que permite a um copiar-colar entre telas parecidas trocar o significado
   * de um estado sem que nada acuse.
   */
  protected readonly editing = signal<Asset | null | undefined>(undefined);
  protected readonly formOpen = computed(() => this.editing() !== undefined);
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
