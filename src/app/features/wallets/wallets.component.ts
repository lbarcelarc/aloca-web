import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { parseApiError } from '../../core/http/api-errors';
import { FixedIncomeApplication } from '../../core/models/fixed-income.models';
import { Wallet, WalletAssignment } from '../../core/models/wallet.models';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';
import { FieldErrorsComponent } from '../../shared/components/field-errors.component';
import { ModalComponent } from '../../shared/components/modal.component';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { FixedIncomeService } from '../fixed-income/services/fixed-income.service';
import { WalletsService } from '../../core/services/wallets.service';
import { WalletCounts, countsOf } from './utils/wallet-content';
import { ButtonDirective } from '../../shared/directives/button.directive';
import { BadgeDirective } from '../../shared/directives/badge.directive';
import { TermComponent } from '../../shared/components/term.component';

/** Carteira com o que a tela precisa mostrar sem somar nada. */
interface WalletRow {
  wallet: Wallet;
  counts: WalletCounts;
}

@Component({
  selector: 'app-wallets',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TermComponent,
    RouterLink,
    ReactiveFormsModule,
    ColdStartNoticeComponent,
    ModalComponent,
    FieldErrorsComponent,
    MoneyPipe,
    ButtonDirective,
    BadgeDirective,
  ],
  templateUrl: './wallets.component.html',
  styleUrl: './wallets.component.scss',
})
export class WalletsComponent {
  protected readonly service = inject(WalletsService);
  private readonly fixedIncome = inject(FixedIncomeService);
  private readonly builder = inject(FormBuilder);

  protected readonly form = this.builder.nonNullable.group({
    name: ['', [Validators.required]],
  });

  private readonly assignments = signal<WalletAssignment[]>([]);
  private readonly applications = signal<FixedIncomeApplication[]>([]);

  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly loadError = signal('');
  protected readonly actionError = signal('');
  protected readonly editing = signal<Partial<Wallet> | null>(null);
  protected readonly confirming = signal<WalletRow | null>(null);
  protected readonly formError = signal(parseApiError(null));

  protected readonly rows = computed<WalletRow[]>(() =>
    this.service.wallets().map((wallet) => ({
      wallet,
      counts: countsOf(wallet.id, this.assignments(), this.applications()),
    })),
  );

  constructor() {
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.loadError.set('');
    // As três listas são independentes; a contagem só faz sentido com todas.
    forkJoin({
      // Única chamada do app que pede os totais: é aqui que eles aparecem.
      wallets: this.service.list(true),
      assignments: this.service.assignments(),
      applications: this.fixedIncome.list(),
    }).subscribe({
      next: ({ assignments, applications }) => {
        this.assignments.set(assignments);
        this.applications.set(applications);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível carregar as carteiras.');
      },
    });
  }

  protected openCreate(): void {
    this.form.reset({ name: '' });
    this.formError.set(parseApiError(null));
    this.editing.set({});
  }

  protected openRename(wallet: Wallet): void {
    this.form.reset({ name: wallet.name });
    this.formError.set(parseApiError(null));
    this.editing.set(wallet);
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;

    const { name } = this.form.getRawValue();
    const target = this.editing();
    const request = target?.id ? this.service.rename(target.id, name) : this.service.create(name);

    this.busy.set(true);
    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.editing.set(null);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.formError.set(this.describe(error));
      },
    });
  }

  protected remove(wallet: Wallet): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.actionError.set('');
    this.service.remove(wallet.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.confirming.set(null);
        this.load();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.confirming.set(null);
        // 409 aqui significa que a tela estava desatualizada — a API conta o
        // conteúdo de novo e a frase dela é mais precisa que qualquer genérica.
        this.actionError.set(message(error, 'Não foi possível excluir a carteira.'));
        this.load();
      },
    });
  }

  /** 409 na criação/renomeação é nome repetido — erro do campo. */
  private describe(error: unknown) {
    if (error instanceof HttpErrorResponse && error.status === 409) {
      return { fields: { name: ['Já existe uma carteira com esse nome.'] }, general: [] };
    }
    return parseApiError(error, ['name']);
  }
}

/** Frase da API, que nesta feature já vem explicativa e em português. */
function message(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;
  const raw = (error.error as { message?: unknown } | null)?.message;
  return typeof raw === 'string' ? raw : fallback;
}
