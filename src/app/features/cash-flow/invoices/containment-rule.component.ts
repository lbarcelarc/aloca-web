import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { contencao } from '../../../shared/format/containment';

/**
 * O FIO DE CONTENÇÃO — quanto da dívida é esta fatura.
 *
 * ---- por que a porcentagem é a legenda, e não há rótulo de texto ----
 *
 * Medido na produção com dívida de R$ 12.000,00 e fatura de R$ 500,00 (4,2%):
 * o traço proporcional tem 16px num telefone e 26px no desktop, enquanto o
 * rótulo "nesta fatura" tem 73px — 4,4× e 2,8× mais largo que a marca que ele
 * nomeia. O texto "4%" tem 15px, praticamente a largura do traço. Então a
 * proporção É a legenda, e o rótulo de texto deixou de existir.
 *
 * ---- um dispositivo só, nas duas larguras ----
 *
 * O par empilha abaixo de 40rem e fica lado a lado acima. O diagnóstico previa
 * dois desenhos — fio ligando os dois números no desktop, barra sob a fatura no
 * telefone —, e virou UM: a barra mora sempre sob a fatura, com a largura total
 * valendo a dívida. Um fio atravessando a calha do grid quebra quando as
 * colunas empilham, e seriam duas geometrias para manter dizendo a mesma coisa.
 *
 * ---- quando não se desenha ----
 *
 * `contencao()` devolve `null` se a fatura for MAIOR que a dívida, se a dívida
 * for zero ou se houver negativo. O caso da fatura maior acontece de verdade
 * aqui — a dívida deixa de fora compras anteriores à entrada do cartão — e a
 * tela já explica isso em texto. Traço ali seria número mentindo com aparência
 * de rigor.
 *
 * ---- cor ----
 *
 * Nenhuma. O traço usa neutro de borda: não é positivo, não é negativo e não é
 * aviso. É uma medida.
 */
@Component({
  selector: 'app-containment-rule',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './containment-rule.component.html',
  styleUrl: './containment-rule.component.scss',
})
export class ContainmentRuleComponent {
  /** A parte — a fatura do mês. String decimal da API, nunca `number`. */
  readonly part = input.required<string>();
  /** O todo — a dívida no cartão. */
  readonly whole = input.required<string>();

  protected readonly medida = computed(() => contencao(this.part(), this.whole()));
}
