/**
 * VARREDURA DE LARGURA DE LINHA E DE VÃO — o instrumento da passada com dado
 * real.
 *
 * Ela NÃO é guarda e não roda em CI. Ver `CLAUDE.md` › "Largura de linha não
 * vira guarda" para a medição que decidiu isso; em resumo: o jsdom não faz
 * layout (`getBoundingClientRect()` devolve 0 para tudo, medido), e um
 * predicado sobre o `.scss` não consegue decidir se uma linha está limitada,
 * porque o limite quase sempre vem de um ancestral que o componente não
 * escreve.
 *
 * O que ela existe para impedir é a passada ser re-improvisada a cada rodada.
 * Os dois defeitos que ela acha são os que sobreviveram oito rodadas de guarda
 * verde, e os dois têm teto estabelecido na base:
 *
 *   - prosa acima de ~75 caracteres por linha   -> `max-width: 70ch`
 *   - rótulo longe do valor em `space-between`  -> `max-width: 34rem`
 *
 * ⚠️ O teto de vão é 450px, e não 400, porque uma linha JÁ limitada em 34rem
 * (544px) produz naturalmente 400 a 431px de vão — medido em Fiscal e na
 * Início. Com 400 o instrumento acusaria exatamente o conserto que ele existe
 * para pedir.
 *
 * ⚠️ Falsos positivos conhecidos: o cabeçalho de `<app-card>` (título +
 * `card-actions`) mede ~541px, e o CABEÇALHO de página. `space-between` entre o
 * `<h1>` e o seletor de mês espalha de propósito e mede ~508px — ali o vão é
 * o layout, não um rótulo longe do valor dele. Confira o que a coluna `txt`
 * diz antes de aplicar teto.
 *
 * COMO USAR: cole no console do navegador com a tela aberta, em JANELA LARGA e
 * COM DADO — os dois defeitos são invisíveis em janela estreita e em tela
 * vazia, que é exatamente por que o spec não os pega.
 *
 *   copy(await import('/tools/varredura-de-largura.js')) // ou cole o corpo
 *   varreduraDeLargura()
 */
export function varreduraDeLargura({
  tetoCaracteres = 78,
  tetoVao = 450,
  raiz = document.body,
} = {}) {
  /** Largura de um "0" na fonte COMPUTADA do elemento — o `ch` de verdade. */
  function larguraDoCh(el) {
    const cs = getComputedStyle(el);
    const p = document.createElement('span');
    p.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font:${cs.font}`;
    p.textContent = '0';
    document.body.appendChild(p);
    const w = p.getBoundingClientRect().width;
    p.remove();
    return w;
  }

  const prosa = [];
  raiz.querySelectorAll('p,li,dd,span,figcaption').forEach((el) => {
    const t = (el.textContent ?? '').trim();
    // Menos de 80 caracteres não chega a formar uma linha longa, e um
    // elemento que contém outro bloco de texto seria contado duas vezes.
    if (t.length < 80) return;
    if (el.querySelector('p,li,dd')) return;
    const w = el.getBoundingClientRect().width;
    if (!w) return;
    const cpl = Math.round(w / larguraDoCh(el));
    if (cpl > tetoCaracteres) {
      prosa.push({ caracteresPorLinha: cpl, largura: Math.round(w), el, texto: t.slice(0, 60) });
    }
  });

  const vaos = [];
  raiz.querySelectorAll('*').forEach((el) => {
    const cs = getComputedStyle(el);
    if (cs.display !== 'flex' || cs.justifyContent !== 'space-between') return;
    const filhos = el.children;
    if (filhos.length < 2) return;
    const a = filhos[0].getBoundingClientRect();
    const b = filhos[filhos.length - 1].getBoundingClientRect();
    // Só linha única: empilhado, `space-between` distribui na vertical e o vão
    // horizontal não quer dizer nada.
    if (Math.abs(a.top - b.top) > 4) return;
    const vao = Math.round(b.left - a.right);
    if (vao > tetoVao) {
      vaos.push({
        vao,
        el,
        texto: (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40),
      });
    }
  });

  console.table(prosa.map(({ el, ...r }) => r));
  console.table(vaos.map(({ el, ...r }) => r));
  console.log(
    `largura da janela: ${innerWidth}px · prosa acima de ${tetoCaracteres} cpl: ${prosa.length} · vãos acima de ${tetoVao}px: ${vaos.length}`,
  );
  return { prosa, vaos, janela: innerWidth };
}
