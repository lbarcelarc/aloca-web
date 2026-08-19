import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Goal } from '../../core/models/goal.models';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';
import { ModalComponent } from '../../shared/components/modal.component';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { GoalFormComponent } from './goal-form.component';
import { GoalsService } from '../../core/services/goals.service';
import {
  barWidth,
  formatPercentage,
  goalDate,
  showsMonthlyContribution,
  sourceLabel,
} from './utils/goal-progress';

@Component({
  selector: 'app-goals',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ColdStartNoticeComponent, ModalComponent, MoneyPipe, GoalFormComponent],
  template: `
    <section class="feature">
      <header class="page-header">
        <h1>Metas</h1>
        <button type="button" class="btn" (click)="openCreate()">Nova meta</button>
      </header>

      <app-cold-start-notice />

      @if (actionError()) {
        <p class="form-error" role="alert">{{ actionError() }}</p>
      }

      @if (loading()) {
        <p class="muted">Carregando…</p>
      } @else if (loadError()) {
        <p class="form-error" role="alert">{{ loadError() }}</p>
      } @else if (goals().length === 0) {
        <div class="empty-state">
          <h2>Nenhuma meta cadastrada</h2>
          <p>
            Uma meta acompanha sozinha o quanto você já juntou: em vez de lançar aportes à mão, ela
            lê o valor de uma fonte — uma carteira, uma classe de ativo, o patrimônio todo — e
            calcula o progresso a cada consulta.
          </p>
          <button type="button" class="btn" (click)="openCreate()">Nova meta</button>
        </div>
      } @else {
        @for (group of groups(); track group.status) {
          @if (group.items.length > 0) {
            <h2 class="section">{{ group.label }}</h2>

            @if (group.status === 'CANCELADA') {
              <!-- Cancelar é arquivar. Se isso não estiver claro, o usuário
                   confunde com excluir e evita usar. -->
              <p class="muted section-note">
                Metas arquivadas. Cancelar não apaga nada: o nome, o valor-alvo e a fonte continuam
                guardados, e reabrir devolve a meta ao acompanhamento de onde parou.
              </p>
            }

            <ul class="goals">
              @for (goal of group.items; track goal.id) {
                <li [class.archived]="goal.status === 'CANCELADA'">
                  <header>
                    <span class="name">{{ goal.name }}</span>
                    @if (goal.status === 'ATINGIDA') {
                      <span class="badge achieved">Atingida em {{ date(goal.achievedAt) }}</span>
                    } @else if (goal.progress.overdue) {
                      <span class="badge overdue">Prazo vencido</span>
                    }
                  </header>

                  <p class="source muted">{{ source(goal) }}</p>

                  <p class="amounts">
                    <strong>{{ goal.progress.currentAmount | money }}</strong>
                    <span class="muted">de {{ goal.targetAmount | money }}</span>
                  </p>

                  <div class="track" role="presentation">
                    <div
                      class="fill"
                      [class.achieved]="goal.status === 'ATINGIDA'"
                      [style.width.%]="width(goal)"
                    ></div>
                  </div>
                  <p class="percent muted">{{ percent(goal) }}</p>

                  @if (goal.status === 'ATINGIDA') {
                    <!-- Meta atingida não regride: o valor exibido é o do
                         momento do atingimento, não o patrimônio de hoje. -->
                    <p class="note muted">
                      Valor no momento em que foi atingida. Ela continua atingida mesmo que o
                      patrimônio caia depois.
                    </p>
                  } @else {
                    <p class="note">
                      Faltam <strong>{{ goal.progress.remainingAmount | money }}</strong>
                    </p>

                    @if (monthly(goal)) {
                      <p class="note muted">
                        Aporte de
                        <strong>{{ goal.progress.requiredMonthlyContribution | money }}</strong>
                        por mês até {{ date(goal.targetDate) }} —
                        {{ goal.progress.monthsRemaining }}
                        {{ goal.progress.monthsRemaining === 1 ? 'mês' : 'meses' }}.
                        <br />
                        O cálculo não considera rendimento: é o que falta, dividido pelos meses.
                      </p>
                    } @else if (goal.progress.overdue) {
                      <p class="note muted">O prazo era {{ date(goal.targetDate) }}.</p>
                    } @else if (!goal.targetDate) {
                      <p class="note muted">Sem prazo definido.</p>
                    }
                  }

                  <div class="actions">
                    <button type="button" class="btn link" (click)="openEdit(goal)">Editar</button>
                    @if (goal.status === 'EM_ANDAMENTO') {
                      <button type="button" class="btn link" (click)="cancel(goal)">
                        Arquivar
                      </button>
                    } @else if (goal.status === 'CANCELADA') {
                      <button type="button" class="btn link" (click)="reopen(goal)">Reabrir</button>
                    }
                    <button
                      type="button"
                      class="btn link danger-link"
                      (click)="confirming.set(goal)"
                    >
                      Excluir
                    </button>
                  </div>
                </li>
              }
            </ul>
          }
        }
      }

      @if (formOpen()) {
        <app-goal-form [editing]="editing()" (saved)="onSaved()" (dismissed)="closeForm()" />
      }

      @if (confirming(); as goal) {
        <app-modal title="Excluir meta" (dismiss)="confirming.set(null)">
          <p>
            Excluir <strong>{{ goal.name }}</strong
            >? A meta some da lista e o histórico dela é perdido.
          </p>
          <p class="muted">
            Nenhum investimento é afetado — a meta só lê o patrimônio, nunca o movimenta. Se quer
            apenas tirá-la do acompanhamento, use <strong>Arquivar</strong>: ela fica guardada e
            pode ser reaberta.
          </p>
          <div class="form-actions">
            <button type="button" class="btn secondary" (click)="confirming.set(null)">
              Cancelar
            </button>
            <button type="button" class="btn danger" [disabled]="busy()" (click)="remove(goal)">
              Excluir
            </button>
          </div>
        </app-modal>
      }
    </section>
  `,
  styles: `
    .feature {
      padding: 1.5rem 2rem 3rem;
    }
    h2.section {
      margin: 2rem 0 0.5rem;
      font-size: 1.0625rem;
    }
    h2.section:first-of-type {
      margin-top: 0;
    }
    .section-note {
      margin: 0 0 0.75rem;
      max-width: 46rem;
      font-size: 0.8125rem;
    }
    ul.goals {
      display: grid;
      gap: 1rem;
      grid-template-columns: repeat(auto-fill, minmax(22rem, 1fr));
      margin: 0;
      padding: 0;
      list-style: none;
    }
    ul.goals li {
      padding: 1rem 1.25rem;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      background: #fff;
    }
    ul.goals li.archived {
      background: #f9fafb;
      color: #6b7280;
    }
    ul.goals header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 0.75rem;
      margin-bottom: 0.15rem;
    }
    .name {
      font-weight: 600;
      font-size: 1.0625rem;
    }
    .badge.achieved {
      background: #ecfdf5;
      color: #065f46;
    }
    .badge.overdue {
      background: #fdeceb;
      color: #b3261e;
    }
    .source {
      margin: 0 0 0.6rem;
      font-size: 0.8125rem;
    }
    .amounts {
      margin: 0 0 0.4rem;
      font-size: 1.0625rem;
      font-variant-numeric: tabular-nums;
    }
    .amounts strong {
      margin-right: 0.35rem;
    }
    .amounts .muted {
      font-size: 0.875rem;
    }
    .track {
      height: 0.5rem;
      border-radius: 999px;
      background: #f1f3f5;
      overflow: hidden;
    }
    .fill {
      height: 100%;
      background: #1d4ed8;
    }
    .fill.achieved {
      background: #047857;
    }
    .percent {
      margin: 0.35rem 0 0.6rem;
      font-size: 0.75rem;
    }
    .note {
      margin: 0 0 0.4rem;
      font-size: 0.875rem;
    }
    .actions {
      display: flex;
      gap: 0.75rem;
      margin-top: 0.75rem;
    }
    .btn.link.danger-link {
      color: #b3261e;
    }
  `,
})
export class GoalsComponent {
  private readonly service = inject(GoalsService);

  protected readonly goals = signal<Goal[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly actionError = signal('');
  protected readonly busy = signal(false);

  protected readonly formOpen = signal(false);
  protected readonly editing = signal<Goal | null>(null);
  protected readonly confirming = signal<Goal | null>(null);

  /** Em andamento primeiro; arquivadas por último. */
  protected readonly groups = computed(() => [
    {
      status: 'EM_ANDAMENTO' as const,
      label: 'Em andamento',
      items: this.goals().filter((goal) => goal.status === 'EM_ANDAMENTO'),
    },
    {
      status: 'ATINGIDA' as const,
      label: 'Atingidas',
      items: this.goals().filter((goal) => goal.status === 'ATINGIDA'),
    },
    {
      status: 'CANCELADA' as const,
      label: 'Arquivadas',
      items: this.goals().filter((goal) => goal.status === 'CANCELADA'),
    },
  ]);

  protected readonly width = (goal: Goal) => barWidth(goal.progress.percentage);
  protected readonly percent = (goal: Goal) => formatPercentage(goal.progress.percentage);
  protected readonly source = (goal: Goal) => sourceLabel(goal.source);
  protected readonly date = goalDate;
  protected readonly monthly = showsMonthlyContribution;

  constructor() {
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.service.list().subscribe({
      next: (goals) => {
        this.goals.set(goals);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível carregar as metas.');
      },
    });
  }

  protected openCreate(): void {
    this.editing.set(null);
    this.formOpen.set(true);
  }

  protected openEdit(goal: Goal): void {
    this.editing.set(goal);
    this.formOpen.set(true);
  }

  protected closeForm(): void {
    this.formOpen.set(false);
    this.editing.set(null);
  }

  protected onSaved(): void {
    this.closeForm();
    this.actionError.set('');
    this.load();
  }

  protected cancel(goal: Goal): void {
    this.run(() => this.service.cancel(goal.id), 'Não foi possível arquivar a meta.');
  }

  protected reopen(goal: Goal): void {
    this.run(() => this.service.reopen(goal.id), 'Não foi possível reabrir a meta.');
  }

  protected remove(goal: Goal): void {
    this.run(
      () => this.service.remove(goal.id),
      'Não foi possível excluir a meta.',
      () => this.confirming.set(null),
    );
  }

  /** Ação de uma linha: recarrega a lista no fim, dando certo ou errado. */
  private run(request: () => Observable<unknown>, fallback: string, always?: () => void): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.actionError.set('');
    request().subscribe({
      next: () => {
        this.busy.set(false);
        always?.();
        this.load();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        always?.();
        this.actionError.set(message(error, fallback));
        this.load();
      },
    });
  }
}

/** A API recusa em português e com frase única — ela explica melhor que um genérico. */
function message(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;
  if (error.status === 0) return 'Não foi possível falar com a API. Verifique sua conexão.';
  const raw = (error.error as { message?: unknown } | null)?.message;
  return typeof raw === 'string' ? raw : fallback;
}
