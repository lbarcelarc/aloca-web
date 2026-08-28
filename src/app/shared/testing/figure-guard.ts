/**
 * A GUARDA DO POSTO — e ela cobra AUSÊNCIA, não só declaração errada.
 *
 * Nasceu de três defeitos medidos na produção que teste nenhum via:
 *
 *  - a fatura da Início em Archivo ao lado da dívida em Plex — os dois
 *    números que o bloco existe para comparar, em duas faces;
 *  - o mesmo no valor de pagamento de Faturas e no rótulo do topo do eixo;
 *  - no Fiscal, `.tile strong` (28px), `.tile.withheld strong` (22px) e
 *    `.tax dd` (16px) vencendo a `.ui-figure` por especificidade: três
 *    corpos fora da escala na mesma tela.
 *
 * Os três primeiros são AUSÊNCIA: o slot não escrevia idioma nenhum, e por
 * isso a varredura de fonte (`figure-face.spec`) não tinha o que achar —
 * ela recusa o idioma escrito errado. É a diferença que faz esta guarda ser
 * de DOM RENDERIZADO e não de código-fonte.
 *
 * ---- por que isto funciona no jsdom, que não faz layout ----
 *
 * Medido, não suposto:
 *  - o jsdom APLICA estilo de componente: `.fig{font-size:22px}` computa
 *    `22px`;
 *  - o jsdom NÃO propaga herança de `font-size`: um filho sem regra própria
 *    computa `''` mesmo com o pai declarando 28px.
 *
 * A segunda medição é o que torna `figurasSobrescritas` exata: num teste de
 * componente a folha GLOBAL não está carregada, então a única coisa capaz de
 * dar um `font-size` a um elemento com `.ui-figure` é uma regra do próprio
 * componente. Valor não-vazio = alguém alcançou o posto. Zero falso
 * positivo por ancestral.
 *
 * ---- ESCOPO, declarado de propósito ----
 *
 * `figurasSemIdioma` procura DINHEIRO (texto com `R$`), que é a classe de
 * defeito que aconteceu três vezes. Ela NÃO cobra data, percentual nem
 * contagem em frase: número solto em prosa ("em 1 cartão", "12 parcelas")
 * não é slot de valor, e cobrar tudo faria a guarda gritar onde não há
 * defeito. Quem ampliar o escopo amplia o predicado aqui — e, pela regra da
 * casa, dá antes à guarda nova um caso que ela DEVE pegar.
 */

/** Os idiomas aceitos. Um deles, no elemento ou num ancestral. */
const IDIOMAS = ['ui-figure', 'ui-figure-inline', 'tabular'];

export interface AchadoDeFigura {
  texto: string;
  caminho: string;
}

function caminho(el: Element): string {
  const partes: string[] = [];
  let n: Element | null = el;
  while (n && partes.length < 4) {
    partes.unshift(
      n.tagName.toLowerCase() +
        (n.className ? '.' + String(n.className).trim().replace(/\s+/g, '.') : ''),
    );
    n = n.parentElement;
  }
  return partes.join(' > ');
}

function temIdioma(el: Element): boolean {
  let n: Element | null = el;
  while (n) {
    if (n.tagName === 'APP-MONEY') return true;
    const classes = String(n.className || '').split(/\s+/);
    if (IDIOMAS.some((i) => classes.includes(i))) return true;
    if ((n.tagName === 'TD' || n.tagName === 'TH') && classes.includes('numeric')) return true;
    n = n.parentElement;
  }
  return false;
}

/** Texto que o leitor não vê não tem face. */
function invisivelPorContrato(el: Element): boolean {
  return !!el.closest('.visually-hidden') || el.tagName === 'OPTION' || !!el.closest('option');
}

/** Dinheiro renderizado fora de qualquer slot de figura. */
export function figurasSemIdioma(raiz: HTMLElement): AchadoDeFigura[] {
  const achados: AchadoDeFigura[] = [];
  const passo = raiz.ownerDocument.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  while (passo.nextNode()) {
    const texto = (passo.currentNode.nodeValue ?? '').trim();
    if (!texto.includes('R$')) continue;
    const el = passo.currentNode.parentElement;
    if (!el || invisivelPorContrato(el) || temIdioma(el)) continue;
    achados.push({ texto: texto.slice(0, 40), caminho: caminho(el) });
  }
  return achados;
}

/** Elemento com o posto cujo corpo foi decidido por uma regra de componente. */
export function figurasSobrescritas(raiz: HTMLElement): AchadoDeFigura[] {
  const vista = raiz.ownerDocument.defaultView;
  if (!vista) return [];
  return [...raiz.querySelectorAll('.ui-figure')]
    .map((el) => ({ el, corpo: vista.getComputedStyle(el).fontSize }))
    .filter((x) => x.corpo !== '')
    .map((x) => ({ texto: `font-size: ${x.corpo}`, caminho: caminho(x.el) }));
}
