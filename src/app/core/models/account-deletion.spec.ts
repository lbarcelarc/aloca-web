import { describe, expect, it } from 'vitest';
import {
  TABELAS_DA_EXCLUSAO,
  linhaQueFecha,
  linhasDoRecibo,
  rotuloDaTabela,
} from './account-deletion';

/** O inventário como a API devolveu, medido em 11/09/2026. */
const RECIBO = {
  transactions: 3,
  recurrence_rules: 0,
  budgets: 0,
  fixed_income_applications: 0,
  operations: 0,
  tax_monthly_assessments: 0,
  patrimony_snapshots: 0,
  refresh_tokens: 1,
  accounts: 1,
  categories: 17,
  assets: 0,
  custodians: 0,
  import_batches: 0,
};

describe('vocabulário da exclusão', () => {
  it('traduz as treze tabelas que a API apaga', () => {
    expect(rotuloDaTabela('transactions')).toBe('lançamentos');
    expect(rotuloDaTabela('fixed_income_applications')).toBe('aplicações de renda fixa');
    expect(linhasDoRecibo(RECIBO)).toHaveLength(Object.keys(RECIBO).length);
  });

  /**
   * ⚠️ O TESTE QUE SUSTENTA A DECISÃO DO TIPO ABERTO. Se a API passar a apagar
   * uma tabela nova, a linha aparece com o nome cru em vez de sumir — num
   * documento que é o único registro do que foi destruído, perder uma linha é
   * o pior defeito possível, e some sem deixar rastro porque o total continua
   * vindo pronto da API.
   */
  it('TESTE PELO NEGATIVO: chave desconhecida NÃO é descartada', () => {
    const comTabelaNova = { ...RECIBO, webhooks_de_amanha: 4 };

    const linhas = linhasDoRecibo(comTabelaNova);

    expect(linhas).toHaveLength(Object.keys(RECIBO).length + 1);
    expect(linhas.at(-1)).toEqual({
      chave: 'webhooks_de_amanha',
      rotulo: 'webhooks_de_amanha',
      linhas: 4,
    });
  });

  it('zero vira linha, e não some', () => {
    // "0 operações" é a prova de que não havia nenhuma. A linha ausente se
    // leria como "não sei", que é outra coisa.
    const operacoes = linhasDoRecibo(RECIBO).find((l) => l.chave === 'operations');

    expect(operacoes).toEqual({ chave: 'operations', rotulo: 'operações da carteira', linhas: 0 });
  });

  /**
   * ⚠️ MEDIDO: a API mandou `totalRows: 23` com as linhas somando 22. O que
   * falta é o registro do próprio usuário, que ela apaga e conta sem listar.
   * Sem a linha que fecha, o recibo erra por um e parece conta errada.
   */
  it('a coluna FECHA com o total da API, contando o registro da conta', () => {
    const soma = linhasDoRecibo(RECIBO).reduce((acc, l) => acc + l.linhas, 0);
    expect(soma).toBe(22);

    const fecha = linhaQueFecha(23, soma);

    expect(fecha).toEqual({ rotulo: 'o registro da conta', linhas: 1 });
    expect(soma + (fecha?.linhas ?? 0)).toBe(23);
  });

  it('acima de uma linha de diferença, não afirma o que ela é', () => {
    // Afirmar a composição do resto seria acoplar a tela a uma regra da API
    // que ela não controla.
    expect(linhaQueFecha(30, 22)).toEqual({ rotulo: 'outros registros da conta', linhas: 8 });
  });

  it('TESTE PELO NEGATIVO: coluna que já fecha não ganha linha nenhuma', () => {
    expect(linhaQueFecha(22, 22)).toBeNull();
    expect(linhaQueFecha(20, 22)).toBeNull();
  });

  /**
   * Regra registrada desta base: numa lista escrita em prosa, o separador não
   * pode aparecer DENTRO do item — rótulo com vírgula faz quem lê contar mais
   * itens do que existem. A frase do diálogo de exclusão é montada assim.
   */
  it('nenhum rótulo tem vírgula, porque eles entram numa lista em prosa', () => {
    const comVirgula = TABELAS_DA_EXCLUSAO.filter((t) => t.rotulo.includes(','));

    expect(comVirgula).toEqual([]);
  });
});
