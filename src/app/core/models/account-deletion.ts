/**
 * O VOCABULÁRIO DA EXCLUSÃO — as mesmas palavras antes e depois de apagar.
 *
 * ⚠️ **UM MAPA SÓ, e essa é a razão dele existir.** A tela diz o que VAI sair
 * (no diálogo de confirmação) e o que SAIU (no recibo). Escritas em dois
 * lugares, as duas listas divergiriam na primeira mudança — e a divergência
 * aqui tem forma cruel: a pessoa confirma "lançamentos e aplicações" e recebe
 * um recibo falando de "transações e renda fixa", sem saber se é a mesma coisa
 * num documento que é o único registro que sobra.
 *
 * A ORDEM é a mesma do `DELETION_ORDER` da API — filhos antes de pais —, mas
 * isto aqui NÃO é a fonte de verdade dela: quem apaga é a API, e a ordem aqui
 * é só leitura. Copiar a ordem não custa nada; supor que ela é exaustiva, sim
 * (ver `rotuloDaTabela`).
 */
export interface TabelaExcluida {
  /** A chave exata que a API usa no `deleted` do recibo. */
  chave: string;
  /** Como a linha se chama na tela, no plural, em minúscula. */
  rotulo: string;
}

export const TABELAS_DA_EXCLUSAO: readonly TabelaExcluida[] = [
  { chave: 'transactions', rotulo: 'lançamentos' },
  { chave: 'recurrence_rules', rotulo: 'regras de recorrência' },
  { chave: 'budgets', rotulo: 'orçamentos' },
  { chave: 'fixed_income_applications', rotulo: 'aplicações de renda fixa' },
  { chave: 'operations', rotulo: 'operações da carteira' },
  { chave: 'tax_monthly_assessments', rotulo: 'apurações de imposto' },
  { chave: 'patrimony_snapshots', rotulo: 'pontos da série de patrimônio' },
  { chave: 'refresh_tokens', rotulo: 'sessões abertas' },
  { chave: 'accounts', rotulo: 'contas e cartões' },
  { chave: 'categories', rotulo: 'categorias' },
  { chave: 'assets', rotulo: 'ativos' },
  { chave: 'custodians', rotulo: 'corretoras' },
  { chave: 'import_batches', rotulo: 'lotes de importação da B3' },
];

/**
 * ⚠️ **CHAVE DESCONHECIDA VOLTA COMO VEIO, e nunca é descartada.**
 *
 * A tentação é filtrar o recibo pelas chaves conhecidas — fica mais limpo e
 * some com o problema. Some com a LINHA: no dia em que a API passar a apagar
 * uma tabela nova, a tela deixaria de contá-la num documento que é o único
 * registro do que foi destruído, e nada denunciaria, porque o total continua
 * vindo pronto da API e bateria com a soma que ninguém confere.
 *
 * Mostrar `nome_estranho_de_tabela: 12` é feio e é honesto. Há teste.
 */
export function rotuloDaTabela(chave: string): string {
  return TABELAS_DA_EXCLUSAO.find((t) => t.chave === chave)?.rotulo ?? chave;
}

/**
 * As linhas do recibo, na ordem do mapa, com as desconhecidas no fim.
 *
 * Zero NÃO é escondido: o recibo é um REGISTRO, não um resumo, e "0 operações"
 * é a prova de que não havia nenhuma — informação diferente da ausência da
 * linha, que se leria como "não sei". Quem decide o peso visual é a tela.
 */
export function linhasDoRecibo(deleted: Record<string, number>): {
  chave: string;
  rotulo: string;
  linhas: number;
}[] {
  const conhecidas = TABELAS_DA_EXCLUSAO.filter((t) => t.chave in deleted).map((t) => ({
    chave: t.chave,
    rotulo: t.rotulo,
    linhas: deleted[t.chave],
  }));
  const desconhecidas = Object.keys(deleted)
    .filter((chave) => !TABELAS_DA_EXCLUSAO.some((t) => t.chave === chave))
    .map((chave) => ({ chave, rotulo: rotuloDaTabela(chave), linhas: deleted[chave] }));
  return [...conhecidas, ...desconhecidas];
}

/**
 * ⚠️ **A LINHA QUE FECHA A CONTA — e ela existe porque o recibo NÃO FECHAVA.**
 *
 * Medido em 11/09/2026 contra a API: `totalRows` veio **23** e as treze linhas
 * de `deleted` somam **22**. A diferença é o registro do PRÓPRIO USUÁRIO, que a
 * API apaga e conta no total sem listar — `DELETION_ORDER` cobre as tabelas do
 * usuário, não a linha dele. Está no código de lá: `totalRows += 1` depois do
 * `delete(User)`.
 *
 * Sem esta linha, o único documento que sobra da operação mais destrutiva do
 * app mostra uma coluna que não soma, errando por um. Quem conferir vai
 * encontrar a diferença e não vai ter como saber se faltou apagar alguma coisa
 * — e não há mais ninguém a quem perguntar. É a mesma classe da fatura ao lado
 * da dívida: dois números certos que, sem a linha que os liga, parecem erro.
 *
 * ⚠️ **O RÓTULO SE ADAPTA, e isso não é firula.** Escrever "o registro da
 * conta" fixo seria afirmar a composição do `+1`; no dia em que a API contar
 * outra coisa no total, a frase continuaria afirmando a regra antiga com o
 * número novo do lado — o acoplamento por redação que esta base já pagou. Com
 * diferença de 1 a tela nomeia o que ela é (medido); acima disso ela diz só que
 * há outros registros, que é o que dá para afirmar sem inventar.
 *
 * Diferença zero ou negativa não vira linha nenhuma: não há o que explicar.
 */
export function linhaQueFecha(
  totalRows: number,
  somaDasLinhas: number,
): { rotulo: string; linhas: number } | null {
  const resto = totalRows - somaDasLinhas;
  if (resto <= 0) return null;
  return {
    rotulo: resto === 1 ? 'o registro da conta' : 'outros registros da conta',
    linhas: resto,
  };
}
