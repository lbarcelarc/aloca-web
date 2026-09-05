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
   * A SEGUNDA LINHA DO CABEÇALHO, opcional — a `sub` do redesign.
   *
   * Ela existe para tirar o número do vácuo: "Fatura aberta / Nubank · vence
   * 10 set" diz de que fatura se fala antes de o valor aparecer. Cartão sem
   * `sub` renderiza exatamente como antes: o `@if` não deixa nó nenhum.
   *
   * ⚠️ É RÓTULO, NÃO FRASE. Quem precisar de explicação escreve um parágrafo
   * no corpo do cartão — aqui a linha é curta por construção, e um texto
   * longo empurraria a ação do cabeçalho para fora.
   */
  readonly sub = input('');
  /**
   * A `sub` CARREGA UM VALOR — e por isso ganha a face do número.
   *
   * ⚠️ É OPT-IN, e tem que ser. A face é propriedade do SLOT QUE CARREGA UM
   * VALOR, nunca do lugar: ligá-la em toda `sub` faria "3 contas · disponível
   * agora" e "2 itens abertos" saírem em Plex, e a face voltaria a decorrer de
   * onde o texto calha de estar — o defeito que os três postos existem para
   * tirar.
   *
   * Quem liga é o cartão cuja segunda linha é dinheiro: hoje, "Para onde foi
   * agosto", que escreve ali o total do mês. A guarda do posto
   * (`figure-guard`) acusa dinheiro renderizado fora de um slot de figura, e
   * foi ela que exigiu esta entrada existir em vez de a face ser presumida.
   */
  readonly subFigure = input(false);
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
