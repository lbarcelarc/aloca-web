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

/** Carteira com o que a tela precisa mostrar sem somar nada. */
interface WalletRow {
  wallet: Wallet;
  counts: WalletCounts;
}

@Component({
  selector: 'app-wallets',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    ColdStartNoticeComponent,
    ModalComponent,
    FieldErrorsComponent,
    MoneyPipe,
  ],
  template: `
    <section class="feature">
      <header class="page-header">
        <h1>Carteiras</h1>
        <button type="button" class="btn" (click)="openCreate()">Nova carteira</button>
      </header>

      <p class="intro muted">
        Carteira é um jeito de separar o patrimônio por intenção — reserva, aposentadoria, o que
        fizer sentido. Ela não é onde o dinheiro está: quem guarda o papel é o custodiante, e uma
        mesma carteira pode reunir ativos de várias corretoras.
      </p>

      <!-- A base do total é mista, e dizer isso é obrigação da tela: chamar de
           "valor de mercado" seria falso — a API não tem cotação. -->
      <p class="intro muted">
        O total de cada carteira soma as posições pelo <strong>custo</strong> (o que foi pago por
        elas, não cotação de mercado) e a renda fixa pelo valor de hoje, com os juros contratados
        até a data. Nenhuma cotação de bolsa entra nessa conta.
      </p>

      <app-cold-start-notice />

      @if (actionError()) {
        <p class="form-error" role="alert">{{ actionError() }}</p>
      }

      @if (loading()) {
        <p class="muted">Carregando…</p>
      } @else if (loadError()) {
        <p class="form-error" role="alert">{{ loadError() }}</p>
      } @else {
        <ul class="wallets">
          @for (row of rows(); track row.wallet.id) {
            <li>
              <header>
                <a [routerLink]="['/wallets', row.wallet.id]">{{ row.wallet.name }}</a>
                @if (row.wallet.isDefault) {
                  <span class="badge">Principal</span>
                }
              </header>

              <p class="composition">
                @if (row.counts.total === 0) {
                  <span class="muted">Vazia</span>
                } @else {
                  {{ row.counts.positions }}
                  {{ row.counts.positions === 1 ? 'posição' : 'posições' }}
                  @if (row.counts.applications > 0) {
                    · {{ row.counts.applications }}
                    {{ row.counts.applications === 1 ? 'aplicação' : 'aplicações' }} de renda fixa
                  }
                }
              </p>

              <!-- O total vem pronto da API (includeTotals=true). Continua
                   valendo a regra: o front não soma valor monetário — quem
                   agrega é o backend. -->
              <p class="total">{{ row.wallet.totalValue | money }}</p>

              <div class="actions">
                <a class="btn link" [routerLink]="['/wallets', row.wallet.id]">Ver conteúdo</a>
                <button type="button" class="btn link" (click)="openRename(row.wallet)">
                  Renomear
                </button>
                <!-- A API recusa remover a Principal (400): a ação nem aparece. -->
                @if (!row.wallet.isDefault) {
                  <button type="button" class="btn link danger-link" (click)="confirming.set(row)">
                    Excluir
                  </button>
                }
              </div>
            </li>
          }
        </ul>
      }

      @if (editing() !== null) {
        <app-modal
          [title]="editing()?.id ? 'Renomear carteira' : 'Nova carteira'"
          (dismiss)="editing.set(null)"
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
              <label for="wallet-name">Nome</label>
              <input id="wallet-name" type="text" formControlName="name" />
              <span class="hint">Ex.: "Reserva de emergência", "Aposentadoria".</span>
              @if (form.controls.name.touched && form.controls.name.invalid) {
                <app-field-errors [messages]="['Informe o nome da carteira.']" />
              }
              <app-field-errors [messages]="formError().fields['name'] ?? []" />
            </div>
            <div class="form-actions">
              <button type="button" class="btn secondary" (click)="editing.set(null)">
                Cancelar
              </button>
              <button type="submit" class="btn" [disabled]="busy()">
                {{ busy() ? 'Salvando…' : 'Salvar' }}
              </button>
            </div>
          </form>
        </app-modal>
      }

      @if (confirming(); as row) {
        <app-modal title="Excluir carteira" (dismiss)="confirming.set(null)">
          @if (row.counts.total > 0) {
            <!-- Em vez de deixar o usuário bater no 409 da API, a tela explica
                 antes e aponta o caminho. -->
            <p>
              <strong>{{ row.wallet.name }}</strong> ainda tem conteúdo:
              {{ row.counts.positions }}
              {{ row.counts.positions === 1 ? 'posição' : 'posições' }}
              @if (row.counts.applications > 0) {
                e {{ row.counts.applications }}
                {{ row.counts.applications === 1 ? 'aplicação' : 'aplicações' }} de renda fixa
              }
              .
            </p>
            <p>
              Excluir uma carteira não move patrimônio nenhum — por isso a API não deixa. Mova as
              posições para outra carteira primeiro; elas continuam nas mesmas corretoras.
            </p>
            @if (row.counts.applications > 0) {
              <p class="muted">
                As aplicações de renda fixa também são movidas pela tela de conteúdo, uma a uma.
                Mover não resgata nada: o rendimento e o imposto seguem iguais.
              </p>
            }
            <div class="form-actions">
              <button type="button" class="btn secondary" (click)="confirming.set(null)">
                Fechar
              </button>
              <a
                class="btn"
                [routerLink]="['/wallets', row.wallet.id]"
                (click)="confirming.set(null)"
              >
                Ver conteúdo
              </a>
            </div>
          } @else {
            <p>
              Excluir <strong>{{ row.wallet.name }}</strong
              >? A carteira está vazia, então nada de patrimônio é afetado.
            </p>
            <div class="form-actions">
              <button type="button" class="btn secondary" (click)="confirming.set(null)">
                Cancelar
              </button>
              <button
                type="button"
                class="btn danger"
                [disabled]="busy()"
                (click)="remove(row.wallet)"
              >
                Excluir
              </button>
            </div>
          }
        </app-modal>
      }
    </section>
  `,
  styles: `
    .feature {
      padding: 1.5rem 2rem 3rem;
    }
    .intro {
      margin: -0.5rem 0 1.25rem;
      max-width: 46rem;
      font-size: 0.875rem;
    }
    ul.wallets {
      display: grid;
      gap: 1rem;
      grid-template-columns: repeat(auto-fill, minmax(20rem, 1fr));
      margin: 0;
      padding: 0;
      list-style: none;
    }
    ul.wallets li {
      padding: 1rem 1.25rem;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      background: #fff;
    }
    ul.wallets header {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-bottom: 0.35rem;
    }
    ul.wallets header a {
      color: #111827;
      font-weight: 600;
      font-size: 1.0625rem;
      text-decoration: none;
    }
    ul.wallets header a:hover {
      text-decoration: underline;
    }
    .composition {
      margin: 0 0 0.35rem;
      font-size: 0.9375rem;
    }
    .total {
      margin: 0 0 0.75rem;
      font-size: 1.25rem;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .actions {
      display: flex;
      gap: 0.75rem;
      align-items: center;
    }
    a.btn.link {
      text-decoration: underline;
    }
    .btn.link.danger-link {
      color: #b3261e;
    }
    .form-actions a.btn {
      display: inline-block;
      text-decoration: none;
    }
  `,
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
