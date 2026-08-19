import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Goal } from '../../../core/models/goal.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { DashboardStore } from '../dashboard.store';
import { ButtonDirective } from '../../../shared/directives/button.directive';

const MAX_VISIBLE = 3;

@Component({
  selector: 'app-goals-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MoneyPipe, ButtonDirective],
  templateUrl: './goals-block.component.html',
  styleUrl: './goals-block.component.scss',
})
export class GoalsBlockComponent {
  protected readonly store = inject(DashboardStore);
  protected readonly state = this.store.goalList;

  /** Só metas em andamento: atingidas e arquivadas não pedem acompanhamento. */
  private readonly active = computed(() =>
    (this.state().data ?? []).filter((goal) => goal.status === 'EM_ANDAMENTO'),
  );

  protected readonly visible = computed(() => this.active().slice(0, MAX_VISIBLE));
  protected readonly hidden = computed(() => Math.max(0, this.active().length - MAX_VISIBLE));

  /** Geometria: o percentual vem pronto da API (ver goals/utils). */
  protected width(goal: Goal): number {
    const value = Number(goal.progress.percentage);
    return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  }
}
