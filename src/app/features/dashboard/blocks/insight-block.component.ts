import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DashboardStore } from '../dashboard.store';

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
  template: `
    @if (insight(); as text) {
      <section class="block">
        <header>
          <h2>Leitura do seu momento</h2>
          <span class="badge">gerado por IA</span>
        </header>

        <!-- A distinção que muda como o texto é lido: resumo do que já está
             na tela, não conselho de investimento. -->
        <p class="scope muted">
          Este texto foi escrito por um modelo de linguagem a partir
          <strong>dos mesmos números que você já viu acima</strong>. Ele reescreve o que a tela
          mostra — não traz informação nova, não consulta o mercado, não analisa nada por fora e não
          é recomendação de investimento.
        </p>

        <p class="text">{{ text }}</p>

        @if (generatedAt(); as when) {
          <p class="when muted">Gerado em {{ when }}.</p>
        }
      </section>
    }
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
      align-items: center;
      gap: 0.5rem;
      margin-bottom: 0.5rem;
    }
    h2 {
      margin: 0;
      font-size: 1rem;
    }
    .scope {
      margin: 0 0 0.75rem;
      max-width: 48rem;
      font-size: 0.75rem;
      line-height: 1.5;
    }
    .text {
      margin: 0;
      max-width: 48rem;
      font-size: 0.9375rem;
      line-height: 1.6;
    }
    .when {
      margin: 0.75rem 0 0;
      font-size: 0.75rem;
    }
  `,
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
