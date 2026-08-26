import { HttpErrorResponse } from '@angular/common/http';
import { describeOperationError } from './operation-errors';

function badRequest(message: string): HttpErrorResponse {
  return new HttpErrorResponse({
    status: 400,
    error: { message, error: 'Bad Request', statusCode: 400 },
  });
}

describe('tradução do erro de operação', () => {
  it('explica a venda acima da custódia com ativo e corretora', () => {
    // Mensagem real da API, capturada em produção.
    const error = badRequest(
      'Venda de 150 excede a custódia disponível (100) nessa corretora/custodiante',
    );

    const texto = describeOperationError(error, {
      ticker: 'PETR4',
      custodian: 'XP Investimentos',
    });

    expect(texto).toContain('Você tem 100 cotas de PETR4 na XP Investimentos');
    expect(texto).toContain('tentou vender 150');
    expect(texto).toContain('contada por custodiante');
  });

  it('funciona mesmo sem saber o nome do ativo e da corretora', () => {
    const texto = describeOperationError(
      badRequest('Venda de 5 excede a custódia disponível (2) nessa corretora/custodiante'),
    );
    expect(texto).toContain('Você tem 2 cotas');
    expect(texto).toContain('nesse custodiante');
  });

  it('não diz "1 cotas" — o plural acompanha a quantidade', () => {
    // A quantidade vem como texto decimal e a comparação é textual: `"1"` e
    // `"1.00000000"` são a mesma cota, e `parseFloat` não entra nisso.
    const um = describeOperationError(
      badRequest('Venda de 2 excede a custódia disponível (1) nessa corretora/custodiante'),
    );
    expect(um).toContain('Você tem 1 cota ');
    expect(um).not.toContain('1 cotas');
  });

  it('cai na mensagem da API quando o formato muda', () => {
    const texto = describeOperationError(badRequest('Quantidade deve ser maior que zero'));
    expect(texto).toBe('Quantidade deve ser maior que zero');
  });

  it('trata falha de rede sem corpo', () => {
    const texto = describeOperationError(new HttpErrorResponse({ status: 0 }));
    expect(texto).toContain('Não foi possível conectar');
  });
});
