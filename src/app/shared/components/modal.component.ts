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
  template: `
    <div class="backdrop" (click)="dismiss.emit()"></div>
    <div class="card" role="dialog" aria-modal="true" [attr.aria-label]="title()">
      <header>
        <h2>{{ title() }}</h2>
        <button type="button" aria-label="Fechar" (click)="dismiss.emit()">×</button>
      </header>
      <ng-content />
    </div>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 10;
      display: grid;
      place-items: center;
      padding: 1rem;
    }
    .backdrop {
      position: fixed;
      inset: 0;
      background: rgb(17 24 39 / 45%);
    }
    .card {
      position: relative;
      width: min(28rem, 100%);
      max-height: 90dvh;
      overflow-y: auto;
      padding: 1.5rem;
      border-radius: 12px;
      background: #fff;
      box-shadow: 0 10px 30px rgb(0 0 0 / 18%);
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 1rem;
    }
    h2 {
      margin: 0;
      font-size: 1.125rem;
    }
    header button {
      border: 0;
      background: none;
      font-size: 1.5rem;
      line-height: 1;
      cursor: pointer;
      color: #6b7280;
    }
  `,
})
export class ModalComponent {
  readonly title = input.required<string>();
  readonly dismiss = output<void>();
}
