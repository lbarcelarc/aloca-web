import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { formatMoney } from '../format/decimal-format';

/**
 * Valor que pode ser positivo ou negativo.
 *
 * A cor é REFORÇO, nunca o portador da informação: o sinal (+/−) e a palavra
 * ("lucro"/"prejuízo", ou o rótulo que quem chama passar) carregam o
 * significado sozinhos. Isso vale para daltonismo, para impressão em preto e
 * branco e para quem lê a tela por leitor.
 *
 * O sinal sai do texto que a API mandou — `"-20000.00"` começa com `-`. Nada
 * é convertido para número: a classificação é a leitura do primeiro caractere.
 */
@Component({
  selector: 'app-signed-value',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './signed-value.component.html',
  styleUrl: './signed-value.component.scss',
})
export class SignedValueComponent {
  readonly value = input.required<string>();
  /** Palavra para o caso positivo e para o negativo. */
  readonly positiveLabel = input('lucro');
  readonly negativeLabel = input('prejuízo');
  /** Esconde a palavra quando o contexto ao redor já a dá (ex: cabeçalho). */
  readonly showLabel = input(true);

  protected readonly negative = computed(() => this.value().trim().startsWith('-'));
  protected readonly zero = computed(() => !/[1-9]/.test(this.value()));

  /** `"-20000.00"` → `R$ 20.000,00`; o sinal é impresso à parte. */
  protected readonly formatted = computed(() => formatMoney(this.value().trim().replace(/^-/, '')));

  protected readonly label = computed(() =>
    this.negative() ? this.negativeLabel() : this.positiveLabel(),
  );
}
