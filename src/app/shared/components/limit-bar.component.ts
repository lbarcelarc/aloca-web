import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MoneyPipe } from '../pipes/money.pipe';
import { absDecimalText } from '../format/decimal-format';
import type { CardLimitUsage } from '../../core/models/account.models';

/**
 * A barra de uso do limite do cartão.
 *
 * Um componente só, usado na Início e em Faturas: as duas telas mostram o
 * mesmo número com as mesmas ressalvas, e duas implementações divergiriam na
 * primeira mudança de texto.
 *
 * ⚠️ **NÃO RECEBE `null`.** Quem decide não desenhar é a tela, com um `@if`:
 * cartão sem limite cadastrado não tem barra vazia nem barra em zero — as
 * duas leriam como afirmação ("folgado", "esgotado") sobre um número que não
 * existe. Aceitar `null` aqui convidaria a renderizar o nada.
 *
 * ⚠️ **Nada é calculado aqui.** `usedPercent` já vem travado em 100 e
 * `available` já vem pronto — o front não subtrai dinheiro. A única coisa que
 * este componente decide é o TOM.
 */
@Component({
  selector: 'app-limit-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe],
  templateUrl: './limit-bar.component.html',
  styleUrl: './limit-bar.component.scss',
})
export class LimitBarComponent {
  readonly usage = input.required<CardLimitUsage>();
  /**
   * QUANTO DA BARRA É PROSA — e os dois modos servem a perguntas diferentes.
   *
   * - **`full`** (Faturas): o valor comprometido, o limite, a porcentagem, o
   *   que ainda cabe e a ressalva de que o número é um PISO. É a tela de quem
   *   foi olhar o cartão, e ali cada uma dessas linhas tem consumidor.
   * - **`compact`** (Início): a barra e UMA linha — "89% do limite de
   *   R$ 2.800,00 usado". É o card do protótipo.
   *
   * ⚠️ **O QUE `compact` DEIXA DE FORA É REAL, e está declarado**: o valor
   * comprometido, o que ainda cabe e a ressalva do piso. O card da Início tem
   * a divisa para Faturas no cabeçalho, e é lá que os três continuam — a
   * decisão é que a Início dá o indicador e a outra tela dá a conta.
   */
  readonly detail = input<'full' | 'compact'>('full');

  /**
   * O TOM DA BARRA, e ele tem três estados, não dois.
   *
   * `over` não é "erro": passar do limite cadastrado é compatível com
   * rotativo, com limite novo do emissor e com cadastro velho, e o app não
   * distingue nenhum dos três. O tom é de ATENÇÃO, e o texto ao lado carrega
   * a pergunta — pintar de vermelho e calar afirmaria a leitura mais dura.
   *
   * `tight` a partir de 80% existe porque o número que importa quando o
   * limite aperta não é o usado, é o que SOBRA: aos 85% a barra já precisa
   * chamar atenção, e ela é o único aviso antes do estouro.
   */
  /**
   * O valor do estouro, sem o menos.
   *
   * `available` vem negativo quando estourou, e a frase é "passou R$ 300,00"
   * — não "passou -R$ 300,00". É corte de TEXTO, não cálculo: nada é somado
   * nem convertido para `number`.
   */
  protected readonly abs = (value: string) => absDecimalText(value);

  protected readonly tone = computed<'ok' | 'tight' | 'over'>(() => {
    const u = this.usage();
    if (u.overLimit) return 'over';
    return u.usedPercent >= 80 ? 'tight' : 'ok';
  });
}
