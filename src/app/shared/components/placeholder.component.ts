import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Tela provisória das features de negócio ainda não construídas. Cada feature
 * já tem sua pasta, sua rota e seu lazy loading — só falta o conteúdo.
 */
@Component({
  selector: 'app-placeholder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './placeholder.component.html',
  styleUrl: './placeholder.component.scss',
})
export class PlaceholderComponent {
  readonly title = input.required<string>();
}
