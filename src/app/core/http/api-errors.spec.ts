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
});
