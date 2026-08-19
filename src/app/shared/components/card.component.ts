import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Superfície padrão do app. `title` é opcional: há cartões sem cabeçalho. */
@Component({
  selector: 'app-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './card.component.html',
  styleUrl: './card.component.scss',
})
export class CardComponent {
  readonly title = input('');
  /** Remove o respiro interno, para cartão que contém tabela de ponta a ponta. */
  readonly flush = input(false);
}
