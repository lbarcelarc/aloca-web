import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { parseApiError } from './api-errors';

function validationError(messages: string[]): HttpErrorResponse {
  return new HttpErrorResponse({ status: 400, error: { message: messages, statusCode: 400 } });
}

describe('parseApiError', () => {
  it('associa a mensagem ao campo pelo prefixo e traduz a regra', () => {
    const parsed = parseApiError(validationError(['email must be an email']), ['email']);
    expect(parsed.fields['email']).toEqual(['Informe um e-mail válido.']);
    expect(parsed.general).toEqual([]);
  });

  it('deixa passar a frase que a API já mandou em português', () => {
    // Renda fixa valida em português, com a frase inteira pronta.
    const parsed = parseApiError(
      validationError(['contractedRate deve ser um percentual válido, ex: "13.65"']),
      ['contractedRate'],
    );
    expect(parsed.fields['contractedRate']).toEqual(['Deve ser um percentual válido, ex: "13.65"']);
  });

  it('não descarta mensagem sem campo conhecido', () => {
    const parsed = parseApiError(validationError(['algo inesperado aconteceu']), ['email']);
    expect(parsed.general).toEqual(['algo inesperado aconteceu']);
  });

  it('mostra a frase crua da API quando a regra em inglês não está mapeada', () => {
    const parsed = parseApiError(validationError(['principal must be a number']), ['principal']);
    expect(parsed.fields['principal']).toEqual(['principal must be a number']);
  });

  it('explica falha de rede', () => {
    const parsed = parseApiError(new HttpErrorResponse({ status: 0 }));
    expect(parsed.general[0]).toContain('Verifique sua internet');
  });
  /**
   * O 409 DIZ QUAL CAMPO ERROU, e a tela deixa de adivinhar.
   *
   * Isto substituiu uma heurística de redação em `accounts.component.ts`
   * (`message.includes('saldo inicial') ? 'initialBalance' : 'name'`) que
   * NUNCA teve teste — foi assim que ela pôde apodrecer sem ninguém notar,
   * do mesmo jeito que o `/paga|PENDING/` dos lançamentos.
   */
  describe('409 com o campo declarado no corpo', () => {
    const conflito = (message: string, field: string | null) =>
      new HttpErrorResponse({
        status: 409,
        error: { message, error: 'Conflict', statusCode: 409, field },
      });

    it('pendura a mensagem no campo que a API nomeou', () => {
      const parsed = parseApiError(
        conflito('"Nubank" já tem 3 lançamentos: o saldo inicial…', 'initialBalance'),
        ['name', 'initialBalance', 'initialDate'],
      );

      expect(parsed.fields['initialBalance']).toEqual([
        '"Nubank" já tem 3 lançamentos: o saldo inicial…',
      ]);
      expect(parsed.general).toEqual([]);
    });

    /**
     * A frase mudou e o campo NÃO: é a propriedade que a heurística não
     * tinha. Reescrever a mensagem do outro lado deixaria de mandar o erro
     * para o input errado.
     */
    it('não depende da redação: outra frase, mesmo campo', () => {
      const parsed = parseApiError(
        conflito('Qualquer outra redação para o mesmo bloqueio', 'initialBalance'),
        ['name', 'initialBalance'],
      );

      expect(parsed.fields['initialBalance']).toHaveLength(1);
      expect(parsed.fields['name']).toBeUndefined();
    });

    it('TESTE PELO NEGATIVO: com field null a mensagem vai para o balde geral', () => {
      // Num DELETE não há input para apontar, e inventar um poria o erro
      // sobre um campo correto.
      const parsed = parseApiError(
        conflito('"Nubank" tem 3 lançamentos e não pode ser excluída', null),
        ['name', 'initialBalance'],
      );

      expect(parsed.general).toEqual(['"Nubank" tem 3 lançamentos e não pode ser excluída']);
      expect(parsed.fields).toEqual({});
    });

    it('TESTE PELO NEGATIVO: sem field, cai na inferência por prefixo de sempre', () => {
      // A API antiga (e todo 400 do class-validator) continua funcionando.
      const semCampo = new HttpErrorResponse({
        status: 400,
        error: { message: ['email must be an email'], statusCode: 400 },
      });

      expect(parseApiError(semCampo, ['email']).fields['email']).toEqual([
        'Informe um e-mail válido.',
      ]);
    });
  });
});
