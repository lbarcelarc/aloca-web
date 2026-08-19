import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  inject,
  input,
  output,
} from '@angular/core';

/**
 * Diálogo modal.
 *
 * Além do visual, esta versão prende o foco dentro do diálogo e o devolve ao
 * elemento que o abriu. Sem isso, o Tab escapa para a página atrás — que está
 * inerte para o mouse mas não para o teclado —, e quem navega por teclado ou
 * leitor de tela fica preso num limbo.
 */
@Component({
  selector: 'app-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './modal.component.html',
  styleUrl: './modal.component.scss',
  host: {
    '(document:keydown.escape)': 'dismiss.emit()',
    '(document:keydown.tab)': 'trap($event)',
  },
})
export class ModalComponent implements AfterViewInit, OnDestroy {
  readonly title = input.required<string>();
  readonly size = input<'sm' | 'md'>('sm');
  readonly dismiss = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly opener = document?.activeElement as HTMLElement | null;

  ngAfterViewInit(): void {
    this.focusable()[0]?.focus();
  }

  ngOnDestroy(): void {
    this.opener?.focus?.();
  }

  /** Ciclo do Tab dentro do diálogo. */
  protected trap(event: Event): void {
    const key = event as KeyboardEvent;
    const items = this.focusable();
    if (items.length === 0) return;

    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;

    if (key.shiftKey && active === first) {
      key.preventDefault();
      last.focus();
    } else if (!key.shiftKey && active === last) {
      key.preventDefault();
      first.focus();
    }
  }

  private focusable(): HTMLElement[] {
    return [
      ...this.host.nativeElement.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((element) => element.offsetParent !== null || element.tagName === 'BUTTON');
  }
}
