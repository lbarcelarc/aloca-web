import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Goal } from '../../../core/models/goal.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { DashboardStore } from '../dashboard.store';

const MAX_VISIBLE = 3;

@Component({
  selector: 'app-goals-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MoneyPipe],
  template: `
    <section class="block">
      <header>
        <h2>Metas</h2>
        <a routerLink="/goals">Ver todas</a>
      </header>

      @if (state().loading) {
        <p class="muted">Carregando…</p>
      } @else if (state().error) {
        <p class="muted">
          Não foi possível carregar as metas.
          <button type="button" class="btn link" (click)="store.loadGoals()">Tentar de novo</button>
        </p>
      } @else if (visible().length === 0) {
        <p class="muted">
          Nenhuma meta em andamento. <a routerLink="/goals">Defina uma</a> para acompanhar o
          progresso por aqui.
        </p>
      } @else {
        <ul>
          @for (goal of visible(); track goal.id) {
            <li>
              <div class="line">
                <span class="name">{{ goal.name }}</span>
                <span class="pct">{{ goal.progress.percentage }}%</span>
              </div>
              <div class="track" role="presentation">
                <div class="fill" [style.width.%]="width(goal)"></div>
              </div>
              <p class="detail muted">
                {{ goal.progress.currentAmount | money }} de {{ goal.targetAmount | money }} ·
                faltam {{ goal.progress.remainingAmount | money }}
              </p>
            </li>
          }
        </ul>
        @if (hidden() > 0) {
          <p class="muted more">
            e mais {{ hidden() }} {{ hidden() === 1 ? 'meta' : 'metas' }} em andamento.
          </p>
        }
      }
    </section>
  `,
  styles: `
    .block {
      padding: 1.1rem 1.4rem;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      background: #fff;
    }
    header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      margin-bottom: 0.6rem;
    }
    h2 {
      margin: 0;
      font-size: 1rem;
    }
    header a {
      color: #1d4ed8;
      font-size: 0.875rem;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      margin-bottom: 0.85rem;
    }
    li:last-child {
      margin-bottom: 0;
    }
    .line {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      font-size: 0.9375rem;
    }
    .pct {
      font-variant-numeric: tabular-nums;
      font-weight: 600;
    }
    .track {
      height: 0.4rem;
      margin: 0.3rem 0 0.25rem;
      border-radius: 999px;
      background: #f1f3f5;
      overflow: hidden;
    }
    .fill {
      height: 100%;
      background: #1d4ed8;
    }
    .detail {
      margin: 0;
      font-size: 0.8125rem;
    }
    .more {
      margin: 0.75rem 0 0;
      font-size: 0.8125rem;
    }
  `,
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
