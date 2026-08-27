/**
 * A CONVERSÃO DE ID, NUM LUGAR SÓ.
 *
 * Os ids da API são INTEIROS. O front recebe id de três fontes que devolvem
 * texto, sempre, e nenhuma delas é vista pelo TypeScript:
 *
 * 1. **Rota** — `paramMap.get('id')` devolve `string | null` mesmo quando a
 *    URL traz `/contas/42`. O Angular não converte, e não tem como saber que
 *    ali mora um número.
 * 2. **`<select>`** — `event.target.value` é `string` por definição do DOM.
 *    No template isso costuma passar por `$any(...)`, que apaga o tipo.
 * 3. **`localStorage`** — devolve `string | null`, e o que foi gravado na
 *    versão anterior do schema é um uuid que hoje não aponta para nada.
 *
 * Nos três casos o erro é SILENCIOSO: `"42" === 42` é falso, então a lista
 * renderiza e nada fica selecionado; o filtro não filtra; a linha destacada
 * não destaca. Nenhum erro no console, nenhuma falha de rede.
 *
 * Por isso a conversão é explícita e mora aqui: se estivesse espalhada como
 * `Number(x)` em cada tela, a próxima tela nasceria sem ela.
 */

/**
 * Texto de rota, de `<select>` ou de armazenamento vira id.
 *
 * Devolve `null` para o que NÃO É um id inteiro — vazio, nulo, uuid antigo,
 * `"abc"`, `"4.2"`, `"42x"`. Nulo é resposta legítima: "não há id aqui", que
 * é o caso de `?conta=` sem valor e do uuid guardado antes da migração.
 *
 * `Number('')` é `0` e `Number(' 42 ')` é `42` — as duas coerções da
 * linguagem que fariam um id aparecer do nada. Por isso a validação é por
 * FORMATO, antes da conversão, e não `Number.isFinite` depois.
 */
export function toId(value: string | number | null | undefined): number | null {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? value : null;
  if (value === null || value === undefined) return null;
  // Só dígitos, sem sinal, sem ponto, sem espaço. Um uuid cai aqui.
  return /^\d+$/.test(value) ? Number(value) : null;
}

/**
 * O mesmo que `toId`, para quando a ausência de id não é um estado possível
 * — id que veio de uma linha já renderizada, por exemplo.
 *
 * Estoura com o valor recebido em vez de devolver `NaN` ou `0`: id inválido
 * chegando aqui é defeito de programação, e `0` seria um id plausível que
 * viajaria para a API e apagaria a coisa errada.
 */
export function requireId(value: string | number | null | undefined): number {
  const id = toId(value);
  if (id === null) throw new Error(`Id inválido: ${JSON.stringify(value)}`);
  return id;
}

/**
 * Id da API pronto para entrar num controle de formulário.
 *
 * O caminho de volta de `toId`: `<select>` e `<input>` guardam TEXTO, e um
 * `number` atribuído a um controle de texto vira `"42"` por coerção em uns
 * lugares e `null` em outros. Aqui a conversão é explícita, e `null`/ausente
 * vira string vazia — que é como um `<select>` representa "nada escolhido".
 */
export function idToControl(id: number | null | undefined): string {
  return id === null || id === undefined ? '' : String(id);
}
