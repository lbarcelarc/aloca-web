import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DashboardStore } from '../dashboard.store';
import { BadgeDirective } from '../../../shared/directives/badge.directive';
import { ButtonDirective } from '../../../shared/directives/button.directive';

/**
 * Leitura interpretativa gerada por LLM, sob demanda.
 *
 * Fica por último de propósito: é interpretação do que já está na tela, não
 * ação e não informação nova. E não sai sozinha — gerar custa uma chamada de
 * LLM, e abrir o dashboard não é o mesmo que querer ler a interpretação. O
 * bloco existe desde o começo explicando o que o texto é; quem decide gerar
 * é a pessoa.
 */
@Component({
  selector: 'app-insight-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BadgeDirective, ButtonDirective],
  templateUrl: './insight-block.component.html',
  styleUrl: './insight-block.component.scss',
})
export class InsightBlockComponent {
  private readonly store = inject(DashboardStore);

  protected readonly generating = computed(() => this.store.insight().loading);
  protected readonly failed = computed(() => this.store.insight().error);

  protected readonly insight = computed(() => {
    const text = this.store.insight().data?.insight;
    return typeof text === 'string' && text.trim() !== '' ? text : null;
  });

  /**
   * A API responde os números mesmo quando a geração do texto falha por
   * dentro. Para a tela isso é indistinguível de sucesso vazio, e é diferente
   * de "ainda não pedi": só vale depois de uma resposta.
   */
  protected readonly emptyAnswer = computed(
    () => this.store.insight().data !== null && this.insight() === null,
  );

  protected readonly generatedAt = computed(() => {
    const raw = this.store.insight().data?.generatedAt;
    if (!raw) return null;
    const [date, time] = raw.split('T');
    const [year, month, day] = date.split('-');
    return `${day}/${month}/${year} às ${(time ?? '').slice(0, 5)}`;
  });

  protected generate(): void {
    if (this.generating()) return;
    this.store.generateInsight();
  }
}
