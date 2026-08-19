import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/**
 * Modal simples para formulários curtos. Existe para o cadastro rápido de
 * custodiante e ativo poder acontecer sem sair do formulário de operação —
 * navegar para outra tela perderia o que já foi preenchido.
 */
@Component({
  selector: 'app-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'dismiss.emit()' },
  templateUrl: './modal.component.html',
  styleUrl: './modal.component.scss',
})
export class ModalComponent {
  readonly title = input.required<string>();
  readonly dismiss = output<void>();
}
