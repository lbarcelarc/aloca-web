import { FormControl } from '@angular/forms';
import {
  caretAfterMask,
  decimalValidator,
  digitsBefore,
  maskDecimalBR,
  toApiDecimal,
} from './decimal-input';

describe('entrada decimal do formulário de operação', () => {
  it('converte o que foi digitado para o formato da API, sem passar por number', () => {
    expect(toApiDecimal('1234,56')).toBe('1234.56');
    expect(toApiDecimal('1.234,56')).toBe('1234.56');
    expect(toApiDecimal('0.0035')).toBe('0.0035');
    expect(toApiDecimal(' 34.90 ')).toBe('34.90');
  });

  it('não arredonda nem normaliza casas decimais', () => {
    expect(toApiDecimal('0,000000015')).toBe('0.000000015');
  });

  it('aceita formatos válidos e recusa lixo', () => {
    for (const valido of ['100', '34,90', '1.234,56', '0.00350000']) {
      expect(decimalValidator(new FormControl(valido))).toBeNull();
    }
    for (const invalido of ['abc', '1,2,3', '10 reais', '--5']) {
      expect(decimalValidator(new FormControl(invalido))).toEqual({ decimal: true });
    }
  });

  it('deixa campo vazio para o validador de obrigatoriedade', () => {
    expect(decimalValidator(new FormControl(''))).toBeNull();
  });
});

describe('máscara pt-BR do campo de valor', () => {
  it('agrupa o milhar com ponto', () => {
    expect(maskDecimalBR('1234')).toBe('1.234');
    expect(maskDecimalBR('1234567')).toBe('1.234.567');
    expect(maskDecimalBR('100')).toBe('100');
  });

  it('trata o ponto digitado como separador DECIMAL', () => {
    // Num teclado numérico, quem digita "1.5" quer um e meio. Ler como
    // milhar produziria "15" — errar por dez num campo de dinheiro.
    expect(maskDecimalBR('1.5')).toBe('1,5');
    expect(maskDecimalBR('1234.56')).toBe('1.234,56');
  });

  it('mantém apenas a primeira vírgula', () => {
    expect(maskDecimalBR('1,2,3')).toBe('1,23');
  });

  it('não arredonda nem completa casas', () => {
    expect(maskDecimalBR('10,5')).toBe('10,5');
    expect(maskDecimalBR('0,000000015')).toBe('0,00000001');
  });

  it('devolve à API o mesmo valor que a máscara mostra', () => {
    expect(toApiDecimal(maskDecimalBR('1234567.89'))).toBe('1234567.89');
  });

  it('o cursor conta dígitos à esquerda, não posições', () => {
    // "1234|" → mascarado "1.234", e o cursor tem que ficar depois do 4,
    // que passou da posição 4 para a 5 por causa do ponto inserido.
    expect(digitsBefore('1234', 4)).toBe(4);
    expect(caretAfterMask('1.234', 4)).toBe(5);
    // No começo do campo ele não sai do lugar.
    expect(caretAfterMask('1.234', 0)).toBe(0);
  });

  /**
   * O TESTE QUE FALTAVA — e que teria evitado corromper dinheiro.
   *
   * Todos os casos acima chamam a máscara UMA vez, sobre o que a pessoa
   * digitou. A diretiva não faz isso: ela reaplica a máscara a cada tecla,
   * sobre a saída anterior. Como a máscara insere pontos de milhar e tratava
   * todo ponto como decimal, a saída dela era entrada inválida para ela
   * mesma.
   */
  it('é IDEMPOTENTE sobre a própria saída', () => {
    for (const valor of ['1234,56', '4250,80', '1234567,89', '1500', '1,5', '0,99', '999']) {
      const uma = maskDecimalBR(valor);

      expect(maskDecimalBR(uma), `remascarar "${uma}"`).toBe(uma);
    }
  });

  it('digitando tecla a tecla, o valor não se desloca', () => {
    // É assim que a diretiva chama: caractere a caractere, remascarando.
    const digitar = (texto: string) =>
      [...texto].reduce((atual, ch) => maskDecimalBR(atual + ch), '');

    // Antes: "4250,80" virava "4,25080" — mil vezes menor, e em silêncio.
    expect(digitar('4250,80')).toBe('4.250,80');
    expect(digitar('1234567,89')).toBe('1.234.567,89');
    expect(digitar('999,99')).toBe('999,99');
    expect(digitar('1,5')).toBe('1,5');
  });

  it('aceita colar o valor já formatado do extrato', () => {
    expect(maskDecimalBR('1.234,56')).toBe('1.234,56');
    expect(maskDecimalBR('4.250,80')).toBe('4.250,80');
    expect(toApiDecimal(maskDecimalBR('1.234,56'))).toBe('1234.56');
  });

  it('e o ponto decimal digitado continua valendo', () => {
    // A exceção do milhar não pode custar o caso que a motivou: `.5` não tem
    // três dígitos, então não é separador de milhar.
    expect(maskDecimalBR('1.5')).toBe('1,5');
    expect(maskDecimalBR('1234.56')).toBe('1.234,56');
  });
});
