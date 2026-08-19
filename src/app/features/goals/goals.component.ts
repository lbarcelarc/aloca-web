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
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { ButtonDirective } from '../../shared/directives/button.directive';
import { BadgeDirective } from '../../shared/directives/badge.directive';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-goals',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ColdStartNoticeComponent,
    ModalComponent,
    MoneyPipe,
    GoalFormComponent,
    EmptyStateComponent,
    ButtonDirective,
    BadgeDirective,
    RouterLink,
  ],
  templateUrl: './goals.component.html',
  styleUrl: './goals.component.scss',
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

  /**
   * Para onde a fonte da meta leva, quando existe tela para ela: carteira e
   * corretora têm; patrimônio total, classe e valor manual não — não há tela
   * que mostre "a classe RENDA_FIXA", e inventar uma seria pior que não linkar.
   */
  protected sourceLink(goal: Goal): { path: unknown[]; params: Record<string, string> } | null {
    const source = goal.source;
    if (source.type === 'CARTEIRA' && source.walletId) {
      return { path: ['/wallets', source.walletId], params: {} };
    }
    if (source.type === 'CUSTODIANTE' && source.custodianId) {
      return { path: ['/portfolio/operations'], params: { custodianId: source.custodianId } };
    }
    return null;
  }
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
