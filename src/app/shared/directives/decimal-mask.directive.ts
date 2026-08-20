import { Directive, ElementRef, inject } from '@angular/core';
import { NgControl } from '@angular/forms';
import { caretAfterMask, digitsBefore, maskDecimalBR } from '../format/decimal-input';

/**
 * Máscara pt-BR no campo de valor, aplicada enquanto se digita.
 *
 * Escreve de volta no controle do formulário com `emitEvent: false`: o valor
 * mascarado é apresentação, e disparar o ciclo de validação a cada tecla faria
 * a mensagem de erro piscar no meio do que a pessoa ainda está digitando. O
 * `toApiDecimal` na hora de enviar continua sendo quem normaliza — a máscara
 * não substitui isso, e nenhuma conta acontece nos dois caminhos.
 *
 * O cursor é reposicionado por CONTAGEM DE DÍGITOS à esquerda, não por
 * posição: a máscara insere pontos, e por posição o cursor pularia sozinho a
 * cada milhar completado.
 */
@Directive({
  selector: 'input[appDecimalMask]',
  host: {
    '(input)': 'onInput($event)',
    inputmode: 'decimal',
    autocomplete: 'off',
  },
})
export class DecimalMaskDirective {
  private readonly element = inject<ElementRef<HTMLInputElement>>(ElementRef);
  private readonly control = inject(NgControl, { optional: true, self: true });

  protected onInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const before = digitsBefore(input.value, input.selectionStart ?? input.value.length);
    const masked = maskDecimalBR(input.value);

    if (masked === input.value) return;

    input.value = masked;
    const caret = caretAfterMask(masked, before);
    input.setSelectionRange(caret, caret);

    this.control?.control?.setValue(masked, { emitEvent: false });
  }
}
