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
  /**
   * Realce da superfície. Nasceu do ladrilho "Você precisa pagar" do Fiscal,
   * que desenhava borda e fundo próprios: com o realce aqui, o cartão continua
   * sendo um só e a tela escolhe o tom em vez de refazer a caixa.
   */
  readonly tone = input<'default' | 'primary' | 'empty'>('default');
}
