import { AssetClass } from '../../core/models/portfolio.models';
import { BadgeTone } from '../../shared/directives/badge.directive';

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
