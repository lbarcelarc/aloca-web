import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';

/**
 * Pilha de avisos. Fica na casca, uma vez só.
 *
 * `aria-live="polite"` para o leitor de tela anunciar sem interromper o que
 * o usuário está fazendo, e cada aviso tem botão de fechar — quem usa teclado
 * ou leitor não deve depender do tempo de sumiço.
 */
@Component({
  selector: 'app-toast-host',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './toast-host.component.html',
  styleUrl: './toast-host.component.scss',
  host: { 'aria-live': 'polite', 'aria-atomic': 'false' },
})
export class ToastHostComponent {
  protected readonly service = inject(ToastService);
}
