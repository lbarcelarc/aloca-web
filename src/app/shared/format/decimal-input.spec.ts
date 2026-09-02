import { FormControl } from '@angular/forms';
import {
  caretAfterMask,
  decimalValidator,
  digitsBefore,
  maskDecimalBR,
  toApiDecimal,
  toDisplayDecimal,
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

  /**
   * ⚠️ A IDA E A VOLTA TÊM QUE DAR O MESMO NÚMERO.
   *
   * O defeito que este bloco fecha corrompia dinheiro por um fator de mil, e
   * era mudo: `toDisplayDecimal("2000.00")` dá `"2.000"`, e sem a regra de
   * milhar em `toApiDecimal` essa string voltava para a API como DUAS
   * unidades. Bastava abrir a edição de uma conta de R$ 2.000,00 e salvar sem
   * tocar no campo.
   *
   * A comparação é de NÚMERO, não de grafia: "100.00" volta como "100", que é
   * o mesmo valor com outra escala e a API aceita — o que não pode mudar é a
   * grandeza.
   */
  describe('ida e volta preserva a grandeza', () => {
    const mesmoNumero = (a: string, b: string) =>
      Number(a).toFixed(4) === Number(b).toFixed(4);

    it.each([
      '2000.00',
      '1000000.00',
      '1234.56',
      '100.00',
      '10.50',
      '0.00',
      '999.99',
      '5000.00',
    ])('%s sobrevive a toDisplayDecimal -> toApiDecimal', (api) => {
      const volta = toApiDecimal(toDisplayDecimal(api));
      expect(mesmoNumero(volta, api)).toBe(true);
    });

    it('o caso que corrompia: 2000 nunca mais vira 2', () => {
      expect(toApiDecimal('2.000')).toBe('2000');
      expect(toApiDecimal('1.000.000')).toBe('1000000');
    });

    /**
     * ⚠️ DEFEITO PRÉ-EXISTENTE, CARACTERIZADO E NÃO CORRIGIDO AQUI.
     *
     * A ida e a volta acima cobrem ESCALA DE DINHEIRO (duas casas), que é a
     * de toda conta, orçamento e transação. Abaixo de um centavo a máscara
     * já quebra ANTES de `toApiDecimal` entrar em cena: `decimalDot` só
     * reconhece uma ou duas casas depois do ponto, então "0.0035" não é
     * tratado como decimal e os pontos são removidos — o resultado é
     * "00.035", que é dez vezes o valor.
     *
     * Isso NÃO é do limite de cartão nem da correção de milhar: é a máscara,
     * e atinge quantidade de CRIPTO (escala 8), não dinheiro. Corrigi-lo
     * significa mexer em `decimalDot`, que roda a cada tecla em todos os
     * campos de valor do app — mudança com raio próprio, que não cabe de
     * carona aqui.
     *
     * Fica um teste de CARACTERIZAÇÃO: ele afirma o comportamento errado,
     * para que a correção futura derrube este teste em vez de passar
     * despercebida.
     */
    it('CARACTERIZAÇÃO: abaixo de um centavo a máscara ainda erra', () => {
      expect(maskDecimalBR('0.0035')).toBe('00.035');
      expect(toDisplayDecimal('0.0035')).toBe('00.035');
    });

    /**
     * ⚠️ SEGUNDO DEFEITO PRÉ-EXISTENTE, também caracterizado e não corrigido.
     *
     * A máscara DESCARTA o sinal de menos: ela reduz a parte inteira a
     * dígitos (`replace(/\D/g, '')`), e o menos não é dígito. Consequência
     * real: abrir a edição de uma conta corrente em cheque especial de
     * −R$ 80,00 mostra "80" no campo, e salvar sem tocar nele grava +80 —
     * a conta salta 160 reais e nada acusa.
     *
     * Não atinge CARTÃO, onde o campo é "Dívida inicial" e o sinal é
     * invertido na fronteira de propósito: lá o positivo na tela é o
     * significado certo. Atinge conta de caixa, que é o único lugar onde o
     * negativo precisa ser exibível.
     *
     * Corrigir é dar ao `maskDecimalBR` um conceito de sinal, e ele roda a
     * cada tecla em todo campo de valor do app — raio próprio, decisão
     * própria.
     */
    it('CARACTERIZAÇÃO: a máscara descarta o sinal negativo', () => {
      expect(maskDecimalBR('-80')).toBe('80');
      expect(toDisplayDecimal('-80.00')).toBe('80');
      expect(toDisplayDecimal('-2000.00')).toBe('2.000');
    });

    it('TESTE PELO NEGATIVO: um ponto decimal continua decimal', () => {
      // Menos de três dígitos depois do ponto é centavo, e mexer nisso
      // erraria por um fator de dez no sentido contrário.
      expect(toApiDecimal('1.5')).toBe('1.5');
      expect(toApiDecimal('34.90')).toBe('34.90');
      expect(toApiDecimal('0.0035')).toBe('0.0035');
    });
  });
});
