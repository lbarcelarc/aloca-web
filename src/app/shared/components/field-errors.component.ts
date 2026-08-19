import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Lista as mensagens de erro de um campo do formulário. */
@Component({
  selector: 'app-field-errors',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './field-errors.component.html',
  styleUrl: './field-errors.component.scss',
})
export class FieldErrorsComponent {
  readonly messages = input<string[]>([]);
}
