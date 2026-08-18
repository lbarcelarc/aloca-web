/**
 * Contratos de renda fixa — conferidos no Swagger e contra a API real.
 *
 * O modelo aqui **não** é o da carteira: não existe quantidade nem preço médio.
 * Uma aplicação é uma unidade indivisível, com principal, data e taxa
 * contratada, e o rendimento sai de juros compostos calculados pela API.
 *
 * Como no resto do projeto, todo valor chega como string com escala fixa
 * (dinheiro com 2 casas, taxa com 4). O front apresenta, nunca converte.
 */

export type PaperType = 'CDB' | 'LCI' | 'LCA';
export type IndexType = 'CDI' | 'IPCA' | 'PREFIXADO';
export type ApplicationStatus = 'ATIVA' | 'RESGATADA';

export interface FixedIncomeApplication {
  id: string;
  custodianId: string;
  walletId: string;
  paperType: PaperType;
  indexType: IndexType;
  /** Taxa efetiva anual, em % a.a. Vem com 4 casas: `"13.6500"`. */
  contractedRate: string;
  principal: string;
  applicationDate: string;
  status: ApplicationStatus;
  /** Preenchidos no resgate; nulos enquanto a aplicação está ATIVA. */
  redemptionDate: string | null;
  grossRedemptionValue: string | null;
  iofWithheld: string | null;
  irWithheld: string | null;
  netRedemptionValue: string | null;
}

export interface CreateApplicationPayload {
  custodianId: string;
  paperType: PaperType;
  indexType: IndexType;
  /**
   * Percentual **efetivo já resolvido** (% a.a.). Para CDI/IPCA a API espera a
   * taxa equivalente calculada pelo usuário — ela não busca indexador de fonte
   * externa nesta versão.
   */
  contractedRate: string;
  principal: string;
  applicationDate: string;
  walletId?: string;
}

/**
 * Resultado de `simulate-redemption` e a base do que o resgate persiste.
 *
 * A ordem do cálculo, verificada contra a produção: rendimento bruto por juros
 * compostos → IOF regressivo sobre o **rendimento** (só CDB, só dentro de 30
 * dias) → IR sobre o rendimento **já líquido de IOF** → valor líquido.
 *
 * `iofRate` e `irRate` são percentuais (`"56.00"`, `"22.50"`), não dinheiro.
 */
export interface RedemptionSimulation {
  daysElapsed: number;
  grossYield: string;
  grossValue: string;
  iofRate: string;
  iofWithheld: string;
  irRate: string;
  irWithheld: string;
  netValue: string;
}
