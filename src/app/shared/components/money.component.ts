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
 * TRÊS `span`, E NENHUM `innerHTML`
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
 */
@Component({
  selector: 'app-money',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="ui-money-sign">{{ parts().sign }}</span
    ><span class="ui-money-cur">{{ parts().currency }}</span
    ><span class="ui-money-val">{{ parts().number }}</span>`,
  styles: `
    :host {
      display: inline;
    }

    /* A moeda sai da disputa: menor, mais leve e em tinta muda. O sinal NÃO
       acompanha — ele fica no corpo do valor. */
    .ui-money-cur {
      font-size: 0.62em;
      font-weight: 500;
      color: var(--text-muted);
    }
  `,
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
