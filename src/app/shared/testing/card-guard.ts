/**
 * A GUARDA DA SUPERFÍCIE — cartão novo não nasce com acolchoamento próprio.
 *
 * O acolchoamento POR DENTRO já é garantia estrutural, e isso foi medido: um
 * pai que escreve `.ui-card { padding: 99px }` ou `app-card .ui-card { … }`
 * não alcança nada (computa `''`), porque o atributo de encapsulamento do
 * `<app-card>` não casa com o seletor de quem está de fora. Só `app-card
 * { padding }` pega — e isso é acolchoamento EM VOLTA do cartão, propriedade
 * de outro elemento, não do cartão.
 *
 * Sobra o caso que nenhum seletor pega: alguém construir o próprio cartão em
 * vez de usar o componente. Foi exatamente o que existia antes desta rodada —
 * `section.block` repetido em seis componentes, com TRÊS acolchoamentos
 * diferentes (0, 20/24 e 17,6/22,4) e um deles sem regra nenhuma, de modo que
 * o saldo da Início, o primeiro número do app, renderizava sem cartão.
 *
 * Por isso a guarda é de AUSÊNCIA, como a do posto: ela procura elementos que
 * SÃO uma superfície — têm fundo, raio e acolchoamento vindos do `.scss` do
 * próprio componente — e não são o cartão.
 *
 * Funciona no jsdom porque estilo de componente É aplicado ali (medido), e a
 * folha global NÃO é carregada num teste de componente: tudo o que aparece em
 * `getComputedStyle` veio do arquivo daquele componente.
 *
 * ---- ESCOPO, e as três isenções ----
 *
 * 1. **Cada componente responde pelo próprio DOM.** Um elemento que está
 *    dentro de OUTRO componente (qualquer ancestral com hífen no nome, abaixo
 *    da raiz do fixture) é problema do spec daquele componente. Sem isto, o
 *    spec de uma tela acusaria o cartão do `<app-modal>` e o botão do
 *    `<app-month-picker>` que ela apenas usa. É isenção ESTRUTURAL — não há
 *    lista de componentes a manter.
 *
 * 2. **Controle não é superfície.** `input`, `select`, `textarea` e `button`
 *    têm fundo, borda e raio por natureza; é o widget, não um cartão.
 *
 * 3. **Caixa de mensagem não é superfície.** `role` de `alert`, `status` ou
 *    `note` diz que aquilo é um recado — o aviso vermelho do resgate
 *    irreversível é o caso concreto, e ele tem cor própria de propósito.
 *
 * Fora dessas três, superfície compartilhada mora em `shared/` e se chama
 * `ui-*`. Quem criar uma superfície nova em `features/` cai aqui, e a
 * resposta certa quase sempre é `<app-card>`.
 */

export interface SuperficieForaDoCartao {
  caminho: string;
  padding: string;
}

function caminho(el: Element): string {
  const partes: string[] = [];
  let n: Element | null = el;
  while (n && partes.length < 3) {
    partes.unshift(
      n.tagName.toLowerCase() +
        (n.className ? '.' + String(n.className).trim().replace(/\s+/g, '.') : ''),
    );
    n = n.parentElement;
  }
  return partes.join(' > ');
}

/**
 * ---- A QUARTA ISENÇÃO FOI REMOVIDA, e a razão é a diferença entre estrutural
 * e nominal ----
 *
 * Existia aqui um `ehVocabularioCompartilhado`, que isentava QUALQUER elemento
 * cuja classe começasse com `ui-`. Ele não está mais neste arquivo, e não deve
 * voltar.
 *
 * As três isenções que sobraram respondem **por que este elemento não é
 * acusável**: ele pertence a outro componente, é um controle de formulário, ou
 * é uma caixa de recado. São propriedades do elemento, verificáveis, e nenhuma
 * delas depende de como alguém o nomeou.
 *
 * A do prefixo respondia outra coisa: **porque tem o nome certo**. E o preço
 * disso foi medido — `.ui-empty` desenhava
 * `padding: var(--space-10) var(--space-6)`, borda tracejada, raio e
 * `--surface-card`: um cartão, com acolchoamento maior que o do `<app-card>`,
 * presente em DEZ telas. Ele não aparecia em contagem nenhuma, e não podia
 * aparecer: no spec de cada uma das dez ele cai na isenção de "mora em outro
 * componente", e no spec dele próprio caía na do prefixo. Ponto cego perfeito.
 *
 * Convenção de nome não é garantia. Era a única isenção que um autor podia
 * conceder a si mesmo escrevendo duas letras.
 */

const CONTROLES = ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'];
const PAPEIS_DE_RECADO = ['alert', 'status', 'note'];

/** Está dentro de outro componente? Então é problema do spec dele. */
function moraEmOutroComponente(el: Element, raiz: HTMLElement): boolean {
  let n = el.parentElement;
  while (n && n !== raiz) {
    if (n.tagName.includes('-')) return true;
    n = n.parentElement;
  }
  return false;
}

function isento(el: Element, raiz: HTMLElement): boolean {
  if (CONTROLES.includes(el.tagName)) return true;
  if (PAPEIS_DE_RECADO.includes(el.getAttribute('role') ?? '')) return true;
  return moraEmOutroComponente(el, raiz);
}

export function superficiesForaDoCartao(raiz: HTMLElement): SuperficieForaDoCartao[] {
  const vista = raiz.ownerDocument.defaultView;
  if (!vista) return [];

  return [...raiz.querySelectorAll('*')]
    .filter((el) => !isento(el, raiz))
    .map((el) => ({ el, cs: vista.getComputedStyle(el) }))
    .filter(({ cs }) => cs.padding !== '' && cs.borderRadius !== '')
    .filter(({ cs }) => cs.background !== '' || cs.backgroundColor !== '' || cs.border !== '')
    .map(({ el, cs }) => ({ caminho: caminho(el), padding: cs.padding }));
}
