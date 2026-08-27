/**
 * Contratos de renda fixa — conferidos no Swagger e contra a API real.
 *
 * O modelo aqui **não** é o da carteira: não existe quantidade nem preço médio.
 * Uma aplicação é uma unidade indivisível, com principal, data e taxa
 * contratada, e o rendimento sai da API — nunca de conta feita aqui.
 *
 * Como no resto do projeto, todo valor chega como string com escala fixa
 * (dinheiro com 2 casas, taxa com 4). O front apresenta, nunca converte.
 */

export type PaperType = 'CDB' | 'LCI' | 'LCA';
export type IndexType = 'CDI' | 'IPCA' | 'PREFIXADO';
export type ApplicationStatus = 'ATIVA' | 'RESGATADA';

/**
 * COMO a taxa foi contratada. Os dois modos coexistem em definitivo —
 * `RESOLVED` não é legado a ser migrado, é o modo certo de papel prefixado
 * para sempre.
 *
 * `RESOLVED` é o default da API quando o campo é OMITIDO, e por isso o campo
 * é opcional na leitura também: linha gravada antes desta feature responde
 * sem ele. Quem decide o modo de uma aplicação é `rateModeOf`, nunca uma
 * leitura direta de `application.rateMode`.
 */
export type RateMode = 'RESOLVED' | 'INDEXED';

/**
 * Até onde a série do indexador alcançou o período pedido.
 *
 * O rótulo VIAJA COM O DADO, na mesma regra do `answers`/`doesNotAnswer` da
 * série de patrimônio: não dá para exibir rendimento indexado sem dizer até
 * quando ele foi de fato apurado. `note` é frase pronta da API e é
 * RENDERIZADA como veio — o front não a reescreve nem recalcula a cobertura.
 */
export interface SeriesCoverage {
  indexType: string;
  /** Primeiro dia que acresce: a data da aplicação. */
  from: string;
  /** Último dia que acresce: a VÉSPERA do resgate (intervalo semiaberto). */
  through: string;
  /** Último dia efetivamente publicado, ou `null` se não há série nenhuma. */
  coveredThrough: string | null;
  /** `coveredThrough` alcança `through`. Quando falso, o valor é PARCIAL. */
  complete: boolean;
  /** Dias ÚTEIS com taxa dentro do intervalo. Não é dias corridos. */
  businessDays: number;
  source: string;
  /** Frase pronta para a tela. Nunca some, nem quando está completo. */
  note: string;
}

export interface FixedIncomeApplication {
  id: number;
  custodianId: number;
  paperType: PaperType;
  indexType: IndexType;
  /** Ausente em linha gravada antes do CDI indexado — ver `rateModeOf`. */
  rateMode?: RateMode | null;
  /**
   * Taxa efetiva anual, em % a.a. (`"13.6500"`).
   *
   * **`null` em papel INDEXED**, e o nulo é significado, não dado faltando: a
   * taxa efetiva de um indexado só existe em relação a um período, e não há
   * número a exibir aqui. Quem escolhe a frase da taxa é `rateLabel`.
   */
  contractedRate: string | null;
  /** Percentual do indexador contratado (`"115.0000"`). Só em INDEXED. */
  indexPercentage: string | null;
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

/**
 * O payload é uma UNIÃO DISCRIMINADA, e isso é a defesa de tipo contra o erro
 * que a tela existe para impedir: os dois campos de taxa nunca podem sair
 * juntos, e nenhum deles pode sair no modo errado. A API recusa as quatro
 * combinações inválidas com 400 e a razão escrita — aqui elas nem se
 * escrevem.
 */
export type CreateApplicationPayload = CreateResolvedPayload | CreateIndexedPayload;

interface CreateApplicationBase {
  custodianId: number;
  paperType: PaperType;
  indexType: IndexType;
  principal: string;
  applicationDate: string;
}

export interface CreateResolvedPayload extends CreateApplicationBase {
  rateMode: 'RESOLVED';
  /** Taxa efetiva anualizada já resolvida (% a.a.), ex: `"13.65"`. */
  contractedRate: string;
}

export interface CreateIndexedPayload extends CreateApplicationBase {
  /** Só CDI: a API recusa IPCA em INDEXED com 400. */
  indexType: 'CDI';
  rateMode: 'INDEXED';
  /** Percentual do indexador, ex: `"115"` para 115% do CDI. NÃO é % a.a. */
  indexPercentage: string;
}

/**
 * Resultado de `simulate-redemption` e a base do que o resgate persiste.
 *
 * A ordem do cálculo, verificada contra a produção: rendimento bruto → IOF
 * regressivo sobre o **rendimento** (só CDB, só dentro de 30 dias) → IR sobre
 * o rendimento **já líquido de IOF** → valor líquido.
 *
 * `iofRate` e `irRate` são percentuais (`"56.00"`, `"22.50"`), não dinheiro.
 *
 * ---
 * AS DUAS CONTAGENS DE DIAS
 *
 * `daysElapsed` são dias CORRIDOS e definem as alíquotas de IOF e IR;
 * `businessDays` são dias ÚTEIS e são o expoente do rendimento indexado. A
 * tela exibe as duas com rótulo próprio — trocar uma pela outra muda a
 * alíquota sem que nenhum total denuncie.
 *
 * `businessDays` e `coverage` são `null` em RESOLVED: não há série, e um `0`
 * ali diria "nenhum dia útil", que é outra coisa.
 */
export interface RedemptionSimulation {
  daysElapsed: number;
  businessDays: number | null;
  grossYield: string;
  grossValue: string;
  iofRate: string;
  iofWithheld: string;
  irRate: string;
  irWithheld: string;
  netValue: string;
  coverage: SeriesCoverage | null;
}

/**
 * O modo de uma aplicação, com o default da API aplicado.
 *
 * `rateMode` ausente é RESOLVED — é a regra que fez a feature nascer sem
 * quebrar rota existente, e ler o campo direto no template devolveria
 * `undefined` para toda linha antiga.
 */
export function rateModeOf(application: { rateMode?: RateMode | null }): RateMode {
  return application.rateMode === 'INDEXED' ? 'INDEXED' : 'RESOLVED';
}
