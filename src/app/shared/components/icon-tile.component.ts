import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent, type IconName } from './icon.component';

/**
 * O LADRILHO NÃO PINTA POR CARD, e as quatro cores do protótipo é que
 * explicam por quê.
 *
 * Elas parecem um sistema e não são. Mapeadas contra os cards que as usam:
 * âmbar em Patrimônio, DARF e no avatar; azul em Agosto, Compras, Posições e
 * Mês a mês; cinza em Fatura, Nubank, projeção e Contas; vermelho em "Precisa
 * de você". Não há regra que sobreviva — projeção é cinza e patrimônio é
 * âmbar, fatura é cinza e DARF é âmbar. É VARIEDADE, com uma exceção: o
 * vermelho da atenção, esse sim, significa alguma coisa.
 *
 * ⚠️ **UM SLOT QUE ÀS VEZES É SEMÂNTICO E ÀS VEZES É DECORATIVO NÃO É NEM
 * UM NEM OUTRO.** Se três cores não querem dizer nada, a quarta não consegue
 * dizer — quem lê não tem como saber que aquele vermelho é sinal.
 *
 * E a medição fecha o caso, nos dois eixos que este projeto já usa:
 *
 * | cor do ladrilho | colide com | ΔE76 |
 * | --- | --- | --- |
 * | âmbar `#e0a94f` | `--brand-apex` | **4,47** |
 * | cinza `#8e9bb8` | `--brand-mid` | **0,00 — o MESMO hex** |
 * | vermelho `#ef6b5b` | `--negative` | **22,5**, abaixo do piso de 25,6 |
 * | azul `#5b8def` | `--primary` | **17,7**, abaixo do piso |
 *
 * Duas colidem com a marca e duas com a paleta semântica, abaixo do piso
 * perceptual — ou seja, uma escolha decorativa e um sinal de verdade vestem a
 * mesma cor. Some-se o contraste: o protótipo põe ícone quase-branco sobre os
 * quatro, dando **1,93:1 a 2,96:1**, os quatro reprovando o 3:1 de objeto
 * gráfico.
 *
 * O que ficou: o ladrilho é NEUTRO (`--surface-sunken`, ícone em
 * `--text-muted`) e só toma cor de um eixo que já existe e é fechado — o
 * `tone` do `<app-card>`. Nenhuma decisão de cor nova, e não há como derivar:
 * `tone` tem três valores e o ladrilho segue dois deles.
 *
 * ⚠️ Se um dia o ladrilho precisar de cor por assunto, ela tem que vir de um
 * eixo SEMÂNTICO com regra — e hoje o app não tipa card. Cor por card seria a
 * variedade do protótipo com outro nome.
 */
/** O papel do ladrilho, não a cor dele — ver a nota no `.scss`. */
export type IconTileTone = 'neutral' | 'amber' | 'blue' | 'slate' | 'alert';

@Component({
  selector: 'app-icon-tile',
  host: {
    '[class.is-amber]': "tone() === 'amber'",
    '[class.is-blue]': "tone() === 'blue'",
    '[class.is-slate]': "tone() === 'slate'",
    '[class.is-alert]': "tone() === 'alert'",
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `<app-icon [name]="name()" />`,
  styleUrl: './icon-tile.component.scss',
})
export class IconTileComponent {
  readonly name = input.required<IconName>();
  /**
   * ⚠️ É PAPEL, NÃO COR. `amber` quer dizer "o número que a tela existe para
   * dar", não "âmbar" — quem escrever `tone="amber"` num ladrilho de lista
   * quebra o mapeamento sem que nada acuse.
   */
  readonly tone = input<IconTileTone>('neutral');
}
