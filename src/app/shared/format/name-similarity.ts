/**
 * Semelhança entre o nome de uma instituição no arquivo e o de uma corretora
 * já cadastrada.
 *
 * ESTE É O ÚNICO LUGAR ONDE O NOME PODE SER NORMALIZADO, e a fronteira
 * importa: a chave de `custodianIds` é a grafia EXATA que veio no arquivo, e
 * a API compara por igualdade sensível a maiúsculas — medido contra a
 * produção, onde `"xp investimentos cctvm s/a"` em minúsculas simplesmente
 * não aplicou o mapeamento. Normalizar a chave em qualquer ponto do caminho
 * faria o mapeamento silenciosamente não valer, e o import criaria a
 * corretora duplicada que a tela existe para evitar.
 *
 * Aqui a normalização é só para COMPARAR, e o resultado é um número — a
 * string normalizada nunca sai desta função.
 */

/** Sufixos societários e de registro que não distinguem uma corretora de outra. */
const NOISE = new Set([
  'sa',
  's/a',
  'ltda',
  'cctvm',
  'ctvm',
  'dtvm',
  'corretora',
  'distribuidora',
  'de',
  'do',
  'da',
  'e',
  'titulos',
  'valores',
  'mobiliarios',
  'cambio',
  'investimentos',
  'financeira',
  'banco',
  's',
  'a',
]);

/** Minúsculas, sem acento, sem pontuação — só para efeito de comparação. */
function tokens(name: string): string[] {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 0 && !NOISE.has(token));
}

/**
 * 0 a 1. Cai no Jaccard dos tokens significativos, com dois atalhos: nome
 * idêntico depois de normalizado é 1, e um nome inteiramente contido no outro
 * ("XP" dentro de "XP INVESTIMENTOS CCTVM S/A") é forte, porque é exatamente
 * o formato do problema — o cadastro curto do usuário contra o nome longo da
 * B3.
 */
export function nameSimilarity(fileName: string, custodianName: string): number {
  const left = tokens(fileName);
  const right = tokens(custodianName);
  if (left.length === 0 || right.length === 0) return 0;

  const a = new Set(left);
  const b = new Set(right);
  const shared = [...a].filter((token) => b.has(token)).length;
  if (shared === 0) return 0;

  const contained = shared === a.size || shared === b.size;
  const union = new Set([...a, ...b]).size;
  const jaccard = shared / union;

  // Contido inteiro vale pelo menos 0.6: "XP" × "XP INVESTIMENTOS CCTVM S/A"
  // dá Jaccard 0.5, e ficaria abaixo de um limiar razoável.
  return contained ? Math.max(jaccard, 0.6) : jaccard;
}

/**
 * A melhor candidata, ou `null` quando ninguém passa do limiar.
 *
 * Devolve SUGESTÃO, não decisão: quem chama é obrigado a pedir confirmação.
 * Aplicar sozinho o palpite é o que esta tela existe para impedir — associar
 * a corretora errada parte a custódia do mesmo jeito que criar uma duplicada,
 * e não há edição de operação para desfazer.
 */
export function suggestCustodian<T extends { id: number; name: string }>(
  fileName: string,
  custodians: readonly T[],
  threshold = 0.5,
): T | null {
  let best: T | null = null;
  let bestScore = 0;

  for (const custodian of custodians) {
    const score = nameSimilarity(fileName, custodian.name);
    if (score > bestScore) {
      best = custodian;
      bestScore = score;
    }
  }

  return bestScore >= threshold ? best : null;
}
