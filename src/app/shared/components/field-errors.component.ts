import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Lista as mensagens de erro de um campo do formulário. */
@Component({
  selector: 'app-field-errors',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (messages().length) {
      <ul class="field-errors">
        @for (message of messages(); track message) {
          <li>{{ message }}</li>
        }
      </ul>
    }
  `,
  styles: `
    .field-errors {
      margin: 0.25rem 0 0;
      padding-left: 1rem;
      color: #b3261e;
      font-size: 0.8125rem;
    }
  `,
})
export class FieldErrorsComponent {
  readonly messages = input<string[]>([]);
}
