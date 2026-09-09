import { AssetClass } from './portfolio.models';

/**
 * Contratos da série de patrimônio — conferidos no código da API e contra a
 * produção, porque o Swagger está fechado lá.
 */

/**
 * A BASE do número, e ela viaja com o dado de propósito.
 *
 * `COST` é patrimônio a custo de aquisição, reconstruível do ledger inteiro.
 * `MARKET` passou a existir com a cotação de ação, e é CAPTURÁVEL apenas: só
 * o mês recém-fechado, imutável depois de gravado, e sem backfill.
 *
 * **As duas convivem como SÉRIES SEPARADAS, nunca como uma linha que muda de
 * base no meio.** É exatamente para isso que este campo existe: sem ele, o
 * gráfico emendaria "quanto eu aportei" com "quanto vale" e o degrau entre os
 * dois pareceria rendimento.
 */
export type PatrimonyBasis = 'COST' | 'MARKET';

/**
 * COMO a linha foi valorizada. `MISTA` é o caso comum, não a borda: basta um
 * papel sem cotação na classe.
 */
export type SnapshotValuation = 'MARKET' | 'COST' | 'MODEL' | 'MISTA';

export interface SnapshotClassValue {
  assetClass: AssetClass;
  value: string;
  valuation: SnapshotValuation;
  pricedPositions: number;
  positionsAtCost: number;
}

/**
 * DE QUE O TOTAL DO MÊS É FEITO.
 *
 * O total a mercado NUNCA é só "a mercado": renda fixa entra a modelo e ação
 * sem cotação entra a custo. Sem isto, um ponto com metade das posições a
 * custo é indistinguível de um inteiramente cotado — mesmo número, nada
 * acompanhando.
 *
 * `priceAsOf` NÃO é a data de corte: capturar julho em 14 de setembro aplica
 * o preço de 14/09 à quantidade de 31/07. Nulo em COST, e nas linhas gravadas
 * antes deste campo existir na API.
 */
export interface SnapshotComposition {
  valuation: SnapshotValuation;
  pricedPositions: number;
  positionsAtCost: number;
  priceAsOf: string | null;
}

/**
 * Um mês da série.
 *
 * `answers` e `doesNotAnswer` vêm da API, e a tela EXIBE as duas: o rótulo do
 * gráfico é dado, não decoração de documentação. Patrimônio a custo responde
 * "quanto eu aportei ao longo do tempo" e não responde "quanto rendeu" —
 * quem lê o gráfico sem essa frase conclui a segunda coisa.
 *
 * ---
 * `answers` É DA SÉRIE; `doesNotAnswer` É DO PONTO
 *
 * A distinção passou a existir quando a API derivou o segundo do conteúdo de
 * cada mês. `answers` é o rótulo da BASE e é igual em todos os pontos de uma
 * série. `doesNotAnswer` varia: um mês inteiramente cotado e um com metade
 * das posições a custo dizem coisas diferentes.
 *
 * Consequência para a tela, e é o defeito que isto corrigiu: exibir o
 * `doesNotAnswer` do PRIMEIRO ponto como legenda do gráfico inteiro declarava
 * sobre sete meses uma frase que só valia para um.
 */
/**
 * DE ONDE veio o preço do ponto.
 *
 * `HISTORICAL_SERIES` é o fechamento do próprio mês — reprodutível.
 * `CAPTURE` é o preço corrente do dia em que a linha foi escrita, e só
 * existe em pontos gravados antes de a reconstrução existir: capturar
 * julho no dia 14 de setembro aplicou o preço de 14/09 à quantidade de
 * 31/07.
 *
 * A série pode MISTURAR os dois, e é por isso que o campo tem que aparecer
 * na tela: um ponto capturado ao lado de reconstruídos não é comparável
 * com o mesmo rigor, e a curva não denuncia isso sozinha.
 *
 * `null` em COST, que não usa preço nenhum.
 */
export type SnapshotPriceSource = 'CAPTURE' | 'HISTORICAL_SERIES';

/**
 * Um papel que não pôde ser precificado, com a razão pronta para a tela.
 *
 * A posição continua DENTRO do total, entrando pelo custo — nunca em zero,
 * nunca sumindo da soma. Sem mostrar isto, o ponto pareceria inteiramente a
 * mercado, que é exatamente o que não pode ficar implícito.
 *
 * As razões NÃO são intercambiáveis, e por isso a tela não as resume numa
 * frase única: `NOT_LISTED_YET` (o papel não era negociado naquele mês) não
 * pede providência nenhuma; `NO_HISTORY` e `UNKNOWN_TICKER` pedem conferir o
 * ticker cadastrado; `PROVIDER_UNAVAILABLE` só pede tentar de novo.
 */
export interface SnapshotHistoryGap {
  ticker: string;
  reason: 'NOT_LISTED_YET' | 'NO_HISTORY' | 'UNKNOWN_TICKER' | 'PROVIDER_UNAVAILABLE';
  /** Frase pronta, escrita pela API. A tela RENDERIZA — não reescreve. */
  note: string;
}

/**
 * A DECOMPOSIÇÃO DO MÊS: `G = V_fim − V_início − F`.
 *
 * A curva a mercado sobe por dois motivos que não se parecem em nada — o dono
 * aportou, ou o patrimônio rendeu —, e ela mostra os dois somados. `netFlow`
 * é o dinheiro que atravessou a fronteira da carteira no mês; o que sobra da
 * variação é ganho.
 *
 * **`value` é `null` em dois casos que a tela NÃO pode tratar igual:**
 *
 * - **ausência**: o primeiro ponto da série não tem mês anterior, e ganho
 *   precisa de dois. Não é recusa, não é problema, não tem conserto —
 *   `previousMonth` vem `null` e é isso que separa os dois casos;
 * - **recusa**: houve troca de base entre os dois meses (uma posição a custo
 *   passou a ter cotação, ou um mês é captura e o outro reconstrução), ou o
 *   mês anterior falta. Aí `previousMonth` existe e `refusedBecause` explica.
 *
 * `doesNotAnswer` vem SEMPRE, inclusive nos meses calculados: o vazamento do
 * provento vale para todos.
 */
export interface SnapshotMonthlyGain {
  previousMonth: string | null;
  startValue: string | null;
  endValue: string;
  netFlow: string;
  value: string | null;
  /** Frase pronta da API. Nula quando `value` existe. */
  refusedBecause: string | null;
  /**
   * A RENTABILIDADE DO MÊS, em pontos percentuais e escala 2 (`"0.92"` é
   * 0,92%). Nula quando a taxa não é apurável.
   *
   * ⚠️ **Nulo aqui NÃO implica ganho recusado.** O ganho em reais pode ser
   * verdadeiro e a razão não: sem valor de início — ou com ele contaminado
   * por troca de base — o quociente não existe, e o valor absoluto continua
   * existindo. É o quarto estado de `gainStateOf`, e tratá-lo como recusa
   * poria alerta sobre um ponto que TEM número.
   *
   * ⚠️ **O símbolo `%` é da FRASE, não do valor** — a API manda pontos
   * percentuais, então `style: 'percent'` do Intl mostraria 92%. Vai à tela
   * por `| decimal`, nunca cru.
   */
  percent: string | null;
  /**
   * Por que a taxa não saiu. Frase pronta da API, renderizada como veio.
   *
   * ⚠️ **Vem NULA quando o próprio ganho foi recusado**, e é essa regra que
   * impede a tela de dizer a mesma coisa duas vezes: ali quem explica é
   * `refusedBecause`. Não-nula só acompanha um `value` que existe.
   */
  percentRefusedBecause: string | null;
  /** Os vazamentos conhecidos. Presente em todo ponto, com ou sem ganho. */
  doesNotAnswer: string;
  /**
   * A CARTEIRA CONTRA O CDI.
   *
   * ⚠️ **`null` INTEIRO quando a rentabilidade não saiu**, e isso é a regra
   * que impede a tela de empilhar três explicações dizendo a mesma coisa: sem
   * taxa não há o que comparar, e a razão já está em `percentRefusedBecause`
   * ou em `refusedBecause`. Do lado da API a nulagem é por CONSTRUÇÃO — o
   * cálculo só roda no fim do caminho feliz da taxa.
   */
  benchmark: GainBenchmark | null;
}

/**
 * A comparação contra o CDI, como a API a entrega.
 *
 * ⚠️ **`scopeLabel` é TEXTO DA API e é renderizado como veio.** A tela não
 * escreve "sobre a carteira toda": se escrevesse, continuaria afirmando o
 * recorte antigo no dia em que a API o estreitasse — e o defeito seria MUDO,
 * porque o número segue renderizando igual. É a mesma regra do `answers`.
 *
 * ⚠️ **`percentOfIndex` passa de 100 e pode ser NEGATIVO**, e nenhum dos dois
 * é erro: bater o índice é passar de 100, e perder num mês em que o CDI rendeu
 * é negativo. Nada é travado — travar seria o defeito do `usedPercent` da
 * barra de limite, que só é travado porque é LARGURA.
 */
export interface GainBenchmark {
  index: 'CDI';
  /** O recorte comparado, em texto pronto. Renderize; não escreva o seu. */
  scopeLabel: string;
  /** Quanto o CDI rendeu no mês, em %. Nulo junto com `percentOfIndex`. */
  indexPercent: string | null;
  /** A carteira em % do CDI. Nulo com a razão em `refusedBecause`. */
  percentOfIndex: string | null;
  /** Frase pronta da API. Nula quando `percentOfIndex` existe. */
  refusedBecause: string | null;
  /**
   * O que a comparação NÃO responde. Presente SEMPRE, inclusive com número.
   *
   * ⚠️ Numa razão o viés do provento é pior que no valor absoluto, e é
   * ENVIESADO: o CDI não tem data-ex e a carteira tem, então o erro anda todo
   * para um lado só.
   */
  doesNotAnswer: string;
}

/**
 * O ganho do ÚLTIMO mês da série a mercado, como a Início o recebe.
 *
 * O mês vem JUNTO e a tela PRECISA mostrá-lo: a série é reconstruída sob
 * demanda, então o último ponto pode não ser o mês passado. Quem não
 * reconstruiu há três meses tem o último ponto três meses atrás, e uma tela
 * que dissesse "seu mês rendeu X" estaria com o número certo e a frase errada.
 */
export interface LatestMarketGain {
  referenceMonth: string;
  gain: SnapshotMonthlyGain;
}

export interface PatrimonySnapshot {
  referenceMonth: string;
  basis: PatrimonyBasis;
  answers: string;
  doesNotAnswer: string;
  cutoffDate: string;
  total: string;
  /** As quatro classes vêm sempre, zeros inclusive — classe zerada é linha com 0. */
  byClass: SnapshotClassValue[];
  /** De que o total DESTE mês é feito. Ver `SnapshotComposition`. */
  composition: SnapshotComposition;
  /** Ver `SnapshotPriceSource`. Nulo em COST e em pontos antigos. */
  priceSource: SnapshotPriceSource | null;
  /**
   * SÓ em `basis: MARKET`. Numa série a custo a variação É o aporte, e
   * chamar isso de ganho seria a confusão que a separação das bases existe
   * para impedir — por isso a API não manda o campo lá, e a tela não desenha
   * a coluna.
   */
  monthlyGain?: SnapshotMonthlyGain;
  capturedAt: string;
}

/**
 * Resultado de remover o ponto de um mês.
 *
 * A rota nasceu porque um ponto MARKET gravado errado era PERMANENTE. Isso
 * mudou em 30/08/2026: as duas séries se reconstroem, e `recapturable` vem
 * `true` nas duas. O que a resposta separa agora é DE QUEM cada uma depende
 * — COST volta do ledger, que é banco próprio; MARKET volta de um provedor
 * externo, que pode não ter mais o papel (deslistagem, troca de ticker).
 *
 * `consequence` é a frase da API e é ela que a tela mostra. `removed` vem no
 * corpo porque, quando o provedor não tiver mais o papel, esta resposta é o
 * único registro do número apagado.
 */
export interface RemoveSnapshotResult {
  removed: PatrimonySnapshot;
  rowsRemoved: number;
  recapturable: boolean;
  consequence: string;
}

/**
 * Resultado de capturar um mês.
 *
 * `staleMonthsWarning` aparece quando o recálculo deixou meses POSTERIORES
 * obsoletos: uma operação retroativa entra na base de custo de todos os meses
 * seguintes, não só do dela. Sem mostrar isso, o gráfico desenha pontos que
 * mentem — e a saída é o backfill.
 */
export interface CaptureSnapshotResult {
  snapshot: PatrimonySnapshot;
  /** `false` quando o mês já tinha ponto gravado. */
  created: boolean;
  /**
   * `true` quando o valor mudou em relação ao que estava gravado.
   *
   * Em MARKET isso deixou de ser sinal de ledger alterado: reconstruir um
   * mês que tinha sido CAPTURADO troca o preço de um dia qualquer pelo
   * fechamento do próprio mês, e o valor muda por isso. Daí `previousTotal`
   * ser obrigatório na tela — sem ele, o número simplesmente muda.
   */
  recalculated: boolean;
  previousTotal?: string;
  historyGaps?: SnapshotHistoryGap[];
  staleMonthsWarning?: string;
}

export interface BackfillResult {
  monthsCaptured: number;
  monthsRecalculated: number;
  from: string | null;
  to: string | null;
  snapshots: PatrimonySnapshot[];
  /** Deduplicado por papel e razão — ver `SnapshotHistoryGap`. */
  historyGaps?: SnapshotHistoryGap[];
}
