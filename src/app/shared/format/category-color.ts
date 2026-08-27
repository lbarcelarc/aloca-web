/**
 * Cor da categoria.
 *
 * A cor aqui é CATEGÓRICA, como a das classes de ativo: verde em "Mercado"
 * não quer dizer "bom", nem vermelho em "Saúde" quer dizer "ruim". Ela existe
 * para o olho reencontrar a mesma categoria ao varrer uma lista longa, e por
 * isso vem sempre acompanhada do NOME — quem não distingue as cores, ou
 * imprime em preto e branco, lê exatamente a mesma informação.
 *
 * **A paleta foi medida, não escolhida no olho** (é o que `_tokens.scss`
 * exige de qualquer cor nova). As nove passam de 3:1 sobre o cartão nos DOIS
 * temas — mínimo de elemento gráfico —, e a menor distância perceptual entre
 * duas delas é ΔE76 29.6, acima do piso de 25.6 da paleta de classes de
 * ativo. Foram medidas contra `--surface-card` claro (#ffffff) e escuro
 * (#171a21) em 24/08/2026.
 *
 * Por que hex fixo e não token de tema: a cor é DADO, escolhida por quem usa e
 * guardada na API (`Category.color`). Um token trocaria a cor da pessoa por
 * uma do tema — e aí não seria mais a cor dela.
 */
export const CATEGORY_PALETTE: string[] = [
  '#3b7dd8', // azul
  '#6366f1', // índigo
  '#d6469b', // magenta
  '#e05a6d', // rosa
  '#e07a1f', // laranja
  '#7f9c26', // oliva
  '#2fa36b', // verde
  '#0d9bc4', // ciano
  '#a1662f', // marrom
];

/** O que basta para pintar: a API devolve os dois em toda categoria. */
interface Colorable {
  id: number;
  color?: string | null;
}

/**
 * Índice estável a partir do id.
 *
 * Determinístico de propósito: a mesma categoria recebe a mesma cor em toda
 * tela e em todo carregamento. Uma cor sorteada a cada render seria pior do
 * que nenhuma — o olho passaria a associar categoria a cor e erraria.
 */
function indexOfId(id: number): number {
  // O hash roda sobre o TEXTO do id. Com id inteiro daria para usar
  // `id % tamanho` direto, e o resultado seria equivalente; manter o hash
  // evita que a distribuição dependa de os ids serem contíguos, o que deixa
  // de ser verdade assim que uma categoria é excluída.
  const texto = String(id);
  let hash = 0;
  for (let i = 0; i < texto.length; i++) {
    hash = (hash * 31 + texto.charCodeAt(i)) >>> 0;
  }
  return hash % CATEGORY_PALETTE.length;
}

/**
 * A cor de uma categoria, sempre resolvida.
 *
 * O `color` da API pode ser nulo — as categorias semeadas no cadastro nascem
 * assim —, e o front mostrava cinza para todas elas. Cinza para metade das
 * categorias não é "cada categoria tem uma cor": é ausência com aparência de
 * escolha. Sem cor gravada, a paleta responde pelo id.
 */
export function categoryColor(category: Colorable): string {
  const chosen = category.color?.trim();
  return chosen ? chosen : CATEGORY_PALETTE[indexOfId(category.id)];
}

/**
 * Cor sugerida para uma categoria NOVA: a menos usada entre as que existem.
 *
 * Antes, toda categoria nova nascia no mesmo `#1D4ED8`. Quem cadastrasse cinco
 * seguidas teria cinco pontos idênticos, e a cor deixaria de distinguir
 * qualquer coisa justamente em quem usa o app o bastante para precisar disso.
 * Continua sendo só um ponto de partida — o campo de cor segue editável.
 */
export function suggestCategoryColor(existing: readonly Colorable[]): string {
  const usage = new Map<string, number>(CATEGORY_PALETTE.map((color) => [color, 0]));
  for (const category of existing) {
    const color = categoryColor(category).toLowerCase();
    if (usage.has(color)) usage.set(color, (usage.get(color) ?? 0) + 1);
  }
  let best = CATEGORY_PALETTE[0];
  let lowest = Number.POSITIVE_INFINITY;
  for (const color of CATEGORY_PALETTE) {
    const count = usage.get(color) ?? 0;
    if (count < lowest) {
      lowest = count;
      best = color;
    }
  }
  return best;
}
