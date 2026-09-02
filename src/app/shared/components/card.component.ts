import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconTileComponent, type IconTileTone } from './icon-tile.component';
import type { IconName } from './icon.component';

/** Superfície padrão do app. `title` é opcional: há cartões sem cabeçalho. */
@Component({
  selector: 'app-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconTileComponent],
  templateUrl: './card.component.html',
  styleUrl: './card.component.scss',
})
export class CardComponent {
  readonly title = input('');
  /**
   * O LADRILHO DO CABEÇALHO, opcional.
   *
   * Ele vive AQUI e não em cada tela porque o cabeçalho do cartão é interno:
   * com `title`, a tela não tem onde encaixar o ícone sem abrir a estrutura.
   * Cartão sem `icon` continua sem ladrilho, que é o caso da maioria.
   */
  readonly icon = input<IconName | ''>('');
  /** O PAPEL do ladrilho — ver `IconTileComponent`. */
  readonly iconTone = input<IconTileTone>('neutral');
  /** Remove o respiro interno, para cartão que contém tabela de ponta a ponta. */
  readonly flush = input(false);
  /**
   * Realce da superfície. Nasceu do ladrilho "Você precisa pagar" do Fiscal,
   * que desenhava borda e fundo próprios: com o realce aqui, o cartão continua
   * sendo um só e a tela escolhe o tom em vez de refazer a caixa.
   */
  readonly tone = input<'default' | 'primary' | 'empty'>('default');
}
