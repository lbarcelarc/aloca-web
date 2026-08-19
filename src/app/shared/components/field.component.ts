import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Rótulo, controle, dica e erros de um campo.
 *
 * O controle entra por `ng-content` em vez de ser criado aqui: assim continua
 * sendo um `<input>`/`<select>` de verdade, com `formControlName`, máscara e
 * atributos próprios, sem uma camada de `ControlValueAccessor` no meio.
 */
@Component({
  selector: 'app-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './field.component.html',
  styleUrl: './field.component.scss',
})
export class FieldComponent {
  readonly label = input.required<string>();
  /** `id` do controle projetado, para o `for` do rótulo. */
  readonly for = input.required<string>();
  readonly hint = input('');
  readonly errors = input<string[]>([]);
  readonly optional = input(false);
}
