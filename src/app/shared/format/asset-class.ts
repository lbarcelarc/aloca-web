import { AssetClass } from '../../core/models/portfolio.models';
import { BadgeTone } from '../directives/badge.directive';

/**
 * Classe de ativo: rótulo, tom do selo e a lista que os formulários oferecem.
 *
 * Mora em `shared/` porque as três telas que precisam disso não são vizinhas:
 * o cadastro de ativos vive em Ajustes, e posições e o formulário de operação
 * vivem em Investimentos. Antes as constantes eram exportadas do próprio
 * componente de cadastro, o que virou import entre features quando o cadastro
 * mudou de lugar.
 */

/** As três classes que o usuário cadastra. Renda fixa não entra: ela não é
 * ativo com ticker, é aplicação com taxa — tem cadastro próprio. */
export const ASSET_CLASSES: { value: AssetClass; label: string }[] = [
  { value: 'ACAO', label: 'Ação' },
  { value: 'BDR', label: 'BDR' },
  { value: 'CRIPTO', label: 'Cripto' },
];

/** Inclui RENDA_FIXA porque a leitura precisa rotular o que a API devolve. */
export const ASSET_CLASS_LABELS: Record<string, string> = {
  ACAO: 'Ação',
  BDR: 'BDR',
  CRIPTO: 'Cripto',
  RENDA_FIXA: 'Renda fixa',
};

/**
 * Tom do selo por classe de ativo.
 *
 * A cor aqui é CATEGÓRICA, não semântica: cripto em laranja não quer dizer
 * "atenção", nem renda fixa em verde quer dizer "bom". Ela existe para o olho
 * separar as linhas ao varrer a tabela — e por isso os quatro tons foram
 * escolhidos com distância perceptual medida entre si, em vez de quatro
 * variações do azul da marca.
 *
 * O selo continua escrevendo o nome da classe: quem não distingue as cores,
 * ou imprime em preto e branco, lê exatamente a mesma informação.
 */
const TONES: Record<AssetClass, BadgeTone> = {
  ACAO: 'acao',
  BDR: 'bdr',
  CRIPTO: 'cripto',
  RENDA_FIXA: 'renda-fixa',
};

export function assetClassTone(assetClass: AssetClass): BadgeTone {
  return TONES[assetClass];
}
