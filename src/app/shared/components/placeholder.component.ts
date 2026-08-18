import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Tela provisória das features de negócio ainda não construídas. Cada feature
 * já tem sua pasta, sua rota e seu lazy loading — só falta o conteúdo.
 */
@Component({
  selector: 'app-placeholder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="placeholder">
      <h2>{{ title() }}</h2>
      <p>Esta tela ainda não foi construída.</p>
    </section>
  `,
  styles: `
    .placeholder {
      padding: 2rem;
      color: #4b5563;
    }
    h2 {
      margin: 0 0 0.5rem;
      color: #111827;
    }
  `,
})
export class PlaceholderComponent {
  readonly title = input.required<string>();
}
