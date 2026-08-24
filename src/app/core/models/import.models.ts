import { AssetClass } from './portfolio.models';
import { OperationType } from './portfolio.models';

/**
 * Contratos da importação do CSV de negociação da B3 — conferidos no código
 * da API e contra a produção.
 */

/** Coluna do arquivo → campo, para corrigir o que a detecção propôs. */
export interface ColumnMapping {
  date?: string;
  side?: string;
  ticker?: string;
  quantity?: string;
  unitPrice?: string;
  institution?: string;
  market?: string;
  /**
   * Taxa POR NEGÓCIO. Não existe no relatório da B3 — as taxas estão na nota
   * —, mas existe em export de corretora. Mapeada, a API RECUSA `noteCosts`:
   * duas fontes de taxa no mesmo import somariam duas vezes.
   */
  fees?: string;
}

/** Os campos que a detecção precisa achar para o arquivo ser interpretável. */
export type MappableField = keyof ColumnMapping;

/**
 * Resposta 400 quando a detecção falha. Ela devolve os cabeçalhos do arquivo
 * e o que faltou, e é isso que permite à tela oferecer a correção em vez de
 * só mostrar um erro.
 */
export interface MappingFailure {
  message: string;
  headers: string[];
  missingFields: MappableField[];
}

export interface ParsedTrade {
  /** Linha no arquivo (1 = primeira linha de dado). */
  line: number;
  date: string;
  type: OperationType;
  ticker: string;
  quantity: string;
  unitPrice: string;
  institution: string;
  fractional: boolean;
  /**
   * Taxa deste negócio: da coluna, quando o arquivo traz, ou a parte que lhe
   * coube no RATEIO do custo da nota. `null` quando não há nenhuma das duas —
   * e aí o preço médio nasce subestimado.
   */
  fees: string | null;
}

export interface RejectedRow {
  line: number;
  reason: string;
  raw: string[];
}

export interface NewAssetPreview {
  ticker: string;
  /** Proposta do heurístico — editável, porque a classe dirige a regra fiscal. */
  proposedClass: AssetClass;
  tradeCount: number;
}

export interface NewCustodianPreview {
  name: string;
  tradeCount: number;
}

/** Uma nota conferida: quanto foi informado e quanto foi distribuído. */
export interface NoteCostSummary {
  date: string;
  institution: string;
  total: string;
  tradeCount: number;
  allocated: string;
}

/** O custo de uma nota, como a tela envia. */
export interface NoteCostInput {
  date: string;
  institution?: string;
  total: string;
}

/**
 * A CONFERÊNCIA: quantidade e preço médio resultantes por par.
 *
 * É o ponto do preview. Divergência contra o extrato da corretora é o sinal
 * de que falta um evento corporativo, que o CSV da B3 não traz.
 */
export interface ImportPositionPreview {
  ticker: string;
  custodianName: string;
  quantity: string;
  avgPrice: string;
  hadPreviousPosition: boolean;
}

export interface ImportPreview {
  fileName: string;
  /** Devolvido ao confirmar: garante que o lote gravado é o conferido. */
  fileHash: string;
  headers: string[];
  columnMapping: ColumnMapping;
  rowCount: number;
  importable: number;
  /** Já existentes no ledger, que serão ignoradas. */
  duplicates: number;
  rejected: RejectedRow[];
  rejectedCount: number;
  rejectedTruncated: boolean;
  noteCosts: NoteCostSummary[];
  /** Negócios sem taxa nenhuma — o preço médio deles fica subestimado. */
  tradesWithoutFees: number;
  newAssets: NewAssetPreview[];
  newCustodians: NewCustodianPreview[];
  positions: ImportPositionPreview[];
  warnings: string[];
  /** Amostra: acima de 500 negócios vem truncada. */
  trades: ParsedTrade[];
  tradesTruncated: boolean;
}

export interface ImportResult {
  batchId: string;
  fileName: string;
  operationCount: number;
  duplicatesIgnored: number;
  createdAssets: string[];
  createdCustodians: string[];
  positions: ImportPositionPreview[];
  noteCosts: NoteCostSummary[];
  tradesWithoutFees: number;
  warnings: string[];
}

/** Origens de importação que a API reconhece. Hoje só há uma. */
export type ImportSource = 'B3_NEGOTIATION';

export interface ImportBatch {
  id: string;
  fileName: string;
  operationCount: number;
  createdAt: string;
  source?: ImportSource;
}
