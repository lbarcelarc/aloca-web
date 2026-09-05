import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { formatMoneyParts } from '../format/decimal-format';

/**
 * Dinheiro com a MOEDA REBAIXADA — só onde o valor domina a linha.
 *
 * Use no posto APURADO: o número que a tela existe para dar. Fora dali o pipe
 * `money` continua sendo o caminho, e a razão é medida, não estética: no
 * espécime, numa coluna de 30 linhas, encolher o `R$` não moveu a borda
 * esquerda um pixel — a célula é um bloco alinhado à direita, e tudo dentro
 * dela desloca junto com o comprimento do número. O argumento que sobrou vale
 * só no herói: tirar a moeda da disputa com o valor.
 *
 * ---
 * QUATRO `span`, E NENHUM `innerHTML`
 *
 * A partição vem de `formatMoneyParts`, que sai de `formatToParts` sobre a
 * MESMA string da API. Nada aqui converte dinheiro para `number` — a regra
 * mais firme do projeto —, e há teste pelo negativo com valor acima de 2^53
 * justamente para que uma conversão futura não passe despercebida.
 *
 * O sinal fica fora do `span` da moeda porque ele é do VALOR: rebaixá-lo
 * junto encolheria a única marca que separa dever de ter. Em pt-BR ele
 * também vem antes da moeda (`-R$ 5,00`), e a ordem aqui é a da locale.
 *
 * `tabular-nums` continua valendo: quem o aplica é `.ui-figure`, no elemento
 * que hospeda este componente, e a herança atravessa os `span`.
 *
 * ---
 * OS CENTAVOS SAEM EM `span` PRÓPRIO, E NÃO NASCEM REBAIXADOS
 *
 * O protótipo escreve o herói como `R$ 8.412<span class="cents">,35</span>`,
 * com as casas em tinta muda. A PARTIÇÃO é do componente; a decisão de
 * rebaixar é do SLOT, e por isso não há estilo para `.ui-money-cents` aqui.
 *
 * ⚠️ A razão é medida em outro lugar desta base: num valor de 44px os
 * centavos pesam o mesmo que os milhares e disputam a leitura; numa COLUNA de
 * tabela é o oposto — o que se compara linha a linha é a vírgula alinhada, e
 * apagar as casas ali tiraria justamente a marca que o `tabular-nums` existe
 * para alinhar. Rebaixar por padrão faria a face do número depender do LUGAR,
 * que é o defeito que os três postos existiram para tirar.
 */
@Component({
  selector: 'app-money',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="ui-money-sign">{{ parts().sign }}</span
    ><span class="ui-money-cur">{{ parts().currency }}</span
    ><span class="ui-money-val">{{ parts().number }}</span
    ><span class="ui-money-cents">{{ parts().cents }}</span>`,
  styleUrl: './money.component.scss',
})
export class MoneyComponent {
  /** A string decimal como a API mandou. Nunca um `number`. */
  readonly value = input<string | null | undefined>(null);
  /** Casas máximas, para preço com casas significativas (cripto). */
  readonly maxFractionDigits = input(2);

  protected readonly parts = computed(() =>
    formatMoneyParts(this.value(), this.maxFractionDigits()),
  );
}
