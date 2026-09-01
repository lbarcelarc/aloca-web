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

const CONTROLES = ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON', 'FIELDSET'];

/**
 * ---- `<label>` QUE ENVOLVE UM CONTROLE É AFORDÂNCIA, NÃO SUPERFÍCIE ----
 *
 * Apareceu ao ligar a guarda no formulário de renda fixa: o `label.choice` de
 * cada modo de taxa tem contorno, raio e acolchoamento, e clicá-lo SELECIONA o
 * rádio que ele contém. É o widget, exatamente como `input` e `button` — só que
 * desenhado em volta do controle em vez de nele.
 *
 * A verificação é estrutural: o `<label>` precisa CONTER um controle. `<label>`
 * solto, que é só texto, continua sendo varrido.
 *
 * `FIELDSET` entrou na lista pelo mesmo motivo, e com um argumento a mais: a
 * borda dele é o padrão do navegador, não uma escolha de quem escreveu.
 */
function ehRotuloDeControle(el: Element): boolean {
  return el.tagName === 'LABEL' && el.querySelector('input, select, textarea') !== null;
}
const PAPEIS_DE_RECADO = ['alert', 'status', 'note'];

/**
 * ---- PÍLULA NÃO É SUPERFÍCIE ----
 *
 * Apareceu quando a guarda passou a enxergar conteúdo PROJETADO: o selo de
 * situação do relatório anual (`padding: 0 var(--space-2)` mais contorno e
 * raio de pílula) casava o predicado, e é um rótulo, não um cartão.
 *
 * A isenção é ESTRUTURAL, e o discriminador é o raio: `--radius-pill` (999px)
 * é geometria de rótulo. Nenhum cartão deste app usa raio de pílula — os
 * cartões usam `--radius-lg`, e um cartão totalmente arredondado não é uma
 * escolha que alguém faça por engano. Isto não é a isenção nominal de volta:
 * ela isentava por NOME de classe, esta olha uma propriedade declarada do
 * elemento, e trocar o raio para o de cartão o traz de volta para a varredura.
 *
 * ⚠️ O jsdom NÃO resolve `var()`, então o que se compara é o TEXTO declarado.
 * Ambas as grafias contam: a variável e o literal.
 */
const RAIO_DE_PILULA = /radius-pill|999px|50%/;

/** Está dentro de outro componente? Então é problema do spec dele. */
/**
 * ---- DE QUEM É ESTE ELEMENTO: do encapsulamento, não do nome da tag ----
 *
 * A isenção "mora em outro componente" existe porque cada spec responde pelo
 * próprio DOM: o spec de uma tela não pode acusar o cartão do `<app-modal>`
 * que ela apenas usa.
 *
 * ⚠️ **A VERSÃO ANTERIOR SUBIA PROCURANDO ANCESTRAL COM HÍFEN NO NOME, e isso
 * isentava conteúdo PROJETADO.** Uma superfície escrita pela TELA, mas
 * colocada dentro de `<app-card>`, tem o cartão como ancestral — e era
 * atribuída ao spec do cartão, que não a escreveu e não pode consertá-la. O
 * buraco era geral, não pontual: desde a rodada do acolchoamento único o app
 * usa `<app-card>` para tudo, então praticamente todo conteúdo de tela é
 * conteúdo projetado.
 *
 * O Angular já responde a pergunta certa. Medido no jsdom, com uma tela que
 * projeta `<div class="minha">` dentro de um `<app-card title="T">`:
 *
 *   raiz    <div>          _nghost-a-c1757287728
 *   →       <app-card>     _ngcontent-a-c1757287728  _nghost-a-c3930315851
 *   →       section.ui-card               _ngcontent-a-c3930315851
 *   →       h2                            _ngcontent-a-c3930315851
 *   →       div.minha      _ngcontent-a-c1757287728   ← o id da RAIZ
 *
 * Conteúdo projetado carrega o encapsulamento de QUEM O ESCREVEU, e não o do
 * hospedeiro. Então a pergunta é: o `_ngcontent-*` deste elemento é o mesmo
 * `_nghost-*` da raiz do fixture?
 *
 * ⚠️ **O atributo só existe quando o componente TEM estilo.** Componente sem
 * `.scss` não recebe nenhum, e aí não há id para comparar — nesse caso vale a
 * heurística antiga, que é conservadora. E é seguro: sem estilo próprio não
 * há superfície própria a acusar.
 */
function idDeAtributo(el: Element, prefixo: string): string | null {
  for (const attr of el.attributes) {
    if (attr.name.startsWith(prefixo)) return attr.name.slice(prefixo.length);
  }
  return null;
}

function moraEmOutroComponente(el: Element, raiz: HTMLElement): boolean {
  const daRaiz = idDeAtributo(raiz, '_nghost-');
  const doElemento = idDeAtributo(el, '_ngcontent-');
  if (daRaiz !== null && doElemento !== null) return doElemento !== daRaiz;

  // Sem encapsulamento para comparar: heurística antiga.
  let n = el.parentElement;
  while (n && n !== raiz) {
    if (n.tagName.includes('-')) return true;
    n = n.parentElement;
  }
  return false;
}

function isento(el: Element, raiz: HTMLElement, raio: string): boolean {
  if (CONTROLES.includes(el.tagName)) return true;
  if (ehRotuloDeControle(el)) return true;
  if (PAPEIS_DE_RECADO.includes(el.getAttribute('role') ?? '')) return true;
  if (RAIO_DE_PILULA.test(raio)) return true;
  return moraEmOutroComponente(el, raiz);
}

export function superficiesForaDoCartao(raiz: HTMLElement): SuperficieForaDoCartao[] {
  const vista = raiz.ownerDocument.defaultView;
  if (!vista) return [];

  return [...raiz.querySelectorAll('*')]
    .map((el) => ({ el, cs: vista.getComputedStyle(el) }))
    .filter(({ el, cs }) => !isento(el, raiz, cs.borderRadius))
    .filter(({ cs }) => cs.padding !== '' && cs.borderRadius !== '')
    .filter(({ cs }) => cs.background !== '' || cs.backgroundColor !== '' || cs.border !== '')
    .map(({ el, cs }) => ({ caminho: caminho(el), padding: cs.padding }));
}
