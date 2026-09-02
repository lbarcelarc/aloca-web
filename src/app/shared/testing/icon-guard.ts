/**
 * ÍCONE É DECORAÇÃO, SEMPRE — e esta guarda cobra as duas metades disso.
 *
 * A regra é uma só porque é a única que sobrevive aos dois casos de uso. Ao
 * lado de texto, o ícone repete o rótulo e anunciá-lo seria dizer a mesma
 * coisa duas vezes. Sozinho num controle, ele PARECE ser o rótulo — e no
 * protótipo o que nomeia esses botões é `title`, que é dica de mouse: some no
 * toque e é nome acessível de última instância. Nos dois casos o ícone é
 * decoração; o que muda é que no segundo alguém PRECISA nomear o controle, e
 * esse alguém é o controle.
 *
 * Por isso são duas varreduras:
 *
 * 1. `iconesAnunciados` — ícone sem `aria-hidden`. Barato, e pega o descuido.
 * 2. `controlesMudos` — controle cujo conteúdo visível é SÓ ícone e que não
 *    tem nome acessível próprio. É esta que pega defeito de verdade: o botão
 *    existe, é clicável, e para quem usa leitor de tela ele não tem nome.
 *
 * ⚠️ **`title` NÃO CONTA como nome aqui, de propósito**, embora conte na
 * especificação como último recurso. Ele não aparece no toque, não aparece no
 * teclado, e é exatamente o que o protótipo usa nos quatro botões só-de-ícone.
 * Aceitá-lo faria a guarda passar justamente no caso que ela existe para pegar.
 */

const CONTROLES = ['BUTTON', 'A', 'SUMMARY'];

function textoVisivel(el: Element): string {
  const clone = el.cloneNode(true) as Element;
  clone.querySelectorAll('app-icon, svg, .visually-hidden, [aria-hidden="true"]').forEach((n) => {
    n.remove();
  });
  return (clone.textContent ?? '').trim();
}

function temNomeProprio(el: Element): boolean {
  const rotulo = el.getAttribute('aria-label')?.trim();
  if (rotulo) return true;
  const referencia = el.getAttribute('aria-labelledby')?.trim();
  if (referencia) return true;
  // Texto só para leitor de tela nomeia o controle e não ocupa a tela — é a
  // saída correta para o botão que precisa ser só ícone.
  return el.querySelector('.visually-hidden')?.textContent?.trim() ? true : false;
}

/** Ícones que chegam à árvore de acessibilidade em vez de sumirem dela. */
export function iconesAnunciados(raiz: Element): Element[] {
  return Array.from(raiz.querySelectorAll('app-icon svg')).filter(
    (svg) => svg.getAttribute('aria-hidden') !== 'true',
  );
}

/** Controles cujo único conteúdo é ícone e que ninguém nomeou. */
export function controlesMudos(raiz: Element): Element[] {
  return Array.from(raiz.querySelectorAll(CONTROLES.join(','))).filter((el) => {
    if (!el.querySelector('app-icon')) return false;
    if (textoVisivel(el)) return false;
    return !temNomeProprio(el);
  });
}

/** Chamada de dentro do helper de render de cada spec, como as irmãs. */
export function assertIconesDecorativos(raiz: Element): void {
  const anunciados = iconesAnunciados(raiz);
  if (anunciados.length > 0) {
    throw new Error(
      `Ícone sem aria-hidden (${anunciados.length}). Ícone é decoração: quem carrega ` +
        `o significado é o texto ao lado, ou o nome acessível do controle.`,
    );
  }

  const mudos = controlesMudos(raiz);
  if (mudos.length > 0) {
    const quais = mudos.map((el) => `<${el.tagName.toLowerCase()}>`).join(', ');
    throw new Error(
      `Controle só de ícone sem nome acessível (${mudos.length}): ${quais}. ` +
        `Use aria-label ou um <span class="visually-hidden">. ` +
        `title não conta: não aparece no toque nem no teclado.`,
    );
  }
}
