import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DashboardStore } from '../dashboard.store';
import { BadgeDirective } from '../../../shared/directives/badge.directive';

/**
 * Leitura interpretativa gerada por LLM.
 *
 * Fica por último de propósito: é interpretação do que já está na tela, não
 * ação e não informação nova. Some inteiro quando o texto não vem — a API
 * responde os números sem o `insight` se a geração falhar, e nesse caso o
 * resto do dashboard continua de pé.
 */
@Component({
  selector: 'app-insight-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BadgeDirective],
  templateUrl: './insight-block.component.html',
  styleUrl: './insight-block.component.scss',
})
export class InsightBlockComponent {
  private readonly store = inject(DashboardStore);

  protected readonly insight = computed(() => {
    const text = this.store.summary().data?.insight;
    return typeof text === 'string' && text.trim() !== '' ? text : null;
  });

  protected readonly generatedAt = computed(() => {
    const raw = this.store.summary().data?.generatedAt;
    if (!raw) return null;
    const [date, time] = raw.split('T');
    const [year, month, day] = date.split('-');
    return `${day}/${month}/${year} às ${(time ?? '').slice(0, 5)}`;
  });
}
