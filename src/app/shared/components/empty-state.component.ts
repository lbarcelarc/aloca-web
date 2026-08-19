import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Tela vazia com explicação e, opcionalmente, a ação que a resolve. */
@Component({
  selector: 'app-empty-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './empty-state.component.html',
  styleUrl: './empty-state.component.scss',
})
export class EmptyStateComponent {
  readonly title = input.required<string>();
  readonly description = input('');
}
