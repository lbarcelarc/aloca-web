import { FormControl } from '@angular/forms';
import { decimalValidator, toApiDecimal } from './decimal-input';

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
