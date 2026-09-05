import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { monthLabel } from '../../../shared/format/month';
import { formatMoney } from '../../../shared/format/decimal-format';
import { DashboardStore } from '../dashboard.store';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { CardComponent } from '../../../shared/components/card.component';
import { IconComponent } from '../../../shared/components/icon.component';
import { categoryColor } from '../../../shared/format/category-color';
import type { TransactionsSummaryCategorySlice } from '../../../core/models/cash-flow.models';

/** Uma fatia já resolvida para desenho: cor, largura e rótulo prontos. */
interface Slice {
  key: string;
  name: string;
  color: string;
  total: string;
  /** Largura em PORCENTAGEM da barra. Geometria adimensional, nunca dinheiro. */
  width: number;
  /** Inteiro para o rótulo. Idem: é tamanho na tela, não valor. */
  percent: number;
  archived: boolean;
  orphaned: boolean;
  categoryId: number | null;
  /** Quantas categorias esta fatia representa — >1 só na fatia agrupada. */
  grouped: number;
}

/** Quantas fatias a legenda nomeia antes de agrupar o resto. */
const NAMED = 5;

/**
 * "Para onde foi agosto" — o gasto do mês por categoria.
 *
 * ZERO CHAMADA NOVA: `byCategory` viaja dentro do resumo do mês que o bloco
 * vizinho já carrega. Foi assim que a API entregou, e é o que torna este card
 * barato o bastante para ficar sempre visível em vez de atrás de um clique.
 *
 * ⚠️ A BARRA USA TODAS AS FATIAS, a legenda só nomeia as maiores. O
 * agrupamento é de LEGENDA — o valor das menores continua desenhado e
 * continua somado em "Outras N". Esconder a cauda seria a tela recriando o
 * top-N que a API se recusou a fazer, e a barra deixaria de somar o total sem
 * nada denunciando.
 *
 * ⚠️ `closes` MANDA. Quando a API diz que as partes não fecham com
 * `expense.total`, o card NÃO desenha a barra: uma proporção sobre um todo
 * que não é o todo é número mentindo com aparência de rigor, e é exatamente o
 * caso que o campo existe para nos entregar em vez de deixar implícito.
 */
@Component({
  selector: 'app-spending-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ButtonDirective, MoneyPipe, CardComponent, IconComponent],
  templateUrl: './spending-block.component.html',
  styleUrl: './spending-block.component.scss',
})
export class SpendingBlockComponent {
  protected readonly store = inject(DashboardStore);

  protected readonly state = this.store.monthSummary;
  protected readonly label = computed(() => monthLabel(this.store.month).toLowerCase());
  /**
   * "Para onde foi agosto" — o mês entra no TÍTULO, ao contrário do bloco do
   * mês, que o deixa no corpo. Aqui a frase só é uma pergunta com o mês
   * dentro; sem ele, "Para onde foi" fica sem sujeito.
   */
  protected readonly heading = computed(() => `Para onde foi ${this.label()}`);

  private readonly data = computed(() => this.state().data?.byCategory ?? null);

  /** A API nunca omite o bloco; ele pode vir com a lista vazia. */
  protected readonly empty = computed(() => {
    const data = this.data();
    return !!data && this.spent(data.categories).length === 0;
  });

  /**
   * As partes fecham com o total? Enquanto não fecharem, nada de barra.
   *
   * O `!== false` (em vez de `=== true`) é deliberado: uma resposta de uma
   * versão anterior da API, sem o campo, cai no caminho que DESENHA. Tratar
   * ausência como falha esconderia o card por um motivo que não é o dele.
   */
  protected readonly closes = computed(() => this.data()?.closes !== false);

  protected readonly total = computed(() => this.data()?.expenseTotal ?? '0');

  /** A ressalva vem pronta da API e é renderizada como veio. */
  protected readonly caveat = computed(() => this.data()?.doesNotAnswer ?? '');

  /**
   * Fatias com gasto. A que só teve lançamento CANCELADO vem com total zero:
   * ela é dado verdadeiro no payload e segmento invisível na barra, então sai
   * daqui — mas não é "escondida", porque não há o que esconder de um zero.
   */
  private spent(
    categories: readonly TransactionsSummaryCategorySlice[],
  ): TransactionsSummaryCategorySlice[] {
    return categories.filter((slice) => /[1-9]/.test(slice.totals.total));
  }

  /**
   * As fatias prontas para desenho.
   *
   * A porcentagem é a ÚNICA divisão desta tela, e ela é geometria: largura de
   * segmento, não dinheiro. Todo valor exibido vem como string da API e nunca
   * passa por aritmética aqui — a regra do projeto não é "não dividir", é não
   * calcular dinheiro no front.
   */
  protected readonly slices = computed<Slice[]>(() => {
    const data = this.data();
    if (!data || !this.closes()) return [];

    const spent = this.spent(data.categories);
    const total = Number(data.expenseTotal);
    if (!Number.isFinite(total) || total <= 0) return [];

    const named = spent.slice(0, NAMED);
    const rest = spent.slice(NAMED);

    const toSlice = (slice: TransactionsSummaryCategorySlice): Slice => {
      const value = Number(slice.totals.total);
      return {
        key: slice.key,
        name: slice.name,
        // Categoria viva pinta pelo id (é a mesma cor que a lista de
        // lançamentos usa); órfã não tem id, e cai no cinza da paleta neutra
        // — inventar uma cor para ela a faria parecer uma categoria comum.
        color:
          slice.categoryId !== null
            ? categoryColor({ id: slice.categoryId, color: slice.color })
            : 'var(--text-muted)',
        total: slice.totals.total,
        width: (value / total) * 100,
        percent: Math.round((value / total) * 100),
        archived: slice.archived,
        orphaned: slice.orphaned,
        categoryId: slice.categoryId,
        grouped: 1,
      };
    };

    return spent.map(toSlice);
  });

  /**
   * O que a LEGENDA nomeia: as maiores, mais uma linha agrupando a cauda.
   *
   * ⚠️ **Separado de `slices()` de propósito, e a separação nasceu de um bug.**
   * Na primeira versão a fatia agrupada era devolvida junto com as
   * individuais, e o template desenhava a lista inteira: a cauda entrava na
   * barra DUAS vezes — uma em segmentos e outra no bloco agrupado —, e a
   * barra passava de 100%. Um teste de largura pegou; no olho, com uma cauda
   * pequena, teria passado.
   *
   * Barra e legenda respondem coisas diferentes: a barra é PROPORÇÃO e precisa
   * de toda fatia; a legenda é LEITURA e não cabe com quinze linhas.
   */
  protected readonly legend = computed<Slice[]>(() => {
    const drawn = this.slices();
    if (drawn.length <= NAMED) return drawn;

    const named = drawn.slice(0, NAMED);
    const rest = drawn.slice(NAMED);
    const restWidth = rest.reduce((acc, slice) => acc + slice.width, 0);
    return [
      ...named,
      {
        key: 'grouped',
        name: `Outras ${rest.length}`,
        color: 'var(--text-muted)',
        // O valor agrupado é a SOMA das menores, e é a única soma de dinheiro
        // desta tela. Feita em centavos INTEIROS sobre strings que a API já
        // devolveu com escala fixa — não em float. Sem ela a legenda mostraria
        // cinco valores sob um total maior, e a diferença ficaria por explicar.
        total: sumCents(rest.map((slice) => slice.total)),
        width: restWidth,
        percent: Math.round(restWidth),
        archived: false,
        orphaned: false,
        categoryId: null,
        grouped: rest.length,
      },
    ];
  });

  /**
   * A SEGUNDA LINHA DO CABEÇALHO — "R$ 5.238,45 em 6 categorias".
   *
   * ⚠️ **O TOTAL SAIU DO CORPO E VEIO PARA CÁ, e isso é posto, não economia
   * de espaço.** Este cartão existe para responder PARA ONDE o dinheiro foi;
   * o quanto é o que qualifica a decomposição, não a tese dela — solto no
   * corpo, em `ui-figure`, ele competia com a barra que é o assunto. É o
   * mesmo arranjo do protótipo.
   *
   * A CONTAGEM É DAS FATIAS DESENHADAS, não das nomeadas: a legenda agrupa a
   * cauda em "Outras N", e contar por ela diria "6 categorias" numa
   * decomposição de quinze.
   */
  protected readonly sub = computed(() => {
    const desenhadas = this.slices().length;
    if (desenhadas === 0) return '';
    const categorias = desenhadas === 1 ? '1 categoria' : `${desenhadas} categorias`;
    return `${formatMoney(this.total())} em ${categorias}`;
  });

  protected readonly hasArchived = computed(() => this.legend().some((slice) => slice.archived));
  protected readonly hasOrphan = computed(() => this.legend().some((slice) => slice.orphaned));
}

/**
 * Soma valores monetários em CENTAVOS INTEIROS.
 *
 * A API devolve toda string com escala fixa de duas casas (é o que o
 * `DecimalSerializerInterceptor` garante), então `"12.34"` vira 1234 sem
 * ambiguidade e a soma acontece em inteiro.
 *
 * ⚠️ **A JUSTIFICATIVA NÃO É "SENÃO O FLOAT ERRA AQUI", e a diferença
 * importa para quem for tentado a simplificar isto.** Medido em 02/09/2026:
 * `values.reduce((a, v) => a + Number(v), 0).toFixed(2)` dá o MESMO resultado
 * em 2,8 milhões de casos aleatórios de 2 a 8 parcelas em magnitude de app —
 * zero contraexemplo. O `toFixed` absorve o erro, porque ele só passa de meio
 * centavo em magnitudes que este app não alcança.
 *
 * O que sustenta a versão inteira são duas coisas, nenhuma delas "o float
 * erraria": a regra do projeto é não passar dinheiro por `number` do JS, e
 * uma soma que só está certa porque o arredondamento final a salva é uma
 * soma cuja correção depende de um detalhe que ninguém está olhando. O custo
 * de não depender disso são doze linhas.
 *
 * O teste desta função reflete isso — ele afirma aritmética exata de
 * centavos, e NÃO afirma ter pegado um erro de float que não existe nesta
 * escala. Um teste com nome de garantia que a implementação errada também
 * passa é pior que teste nenhum.
 */
export function sumCents(values: readonly string[]): string {
  const cents = values.reduce((acc, value) => {
    const [whole = '0', fraction = ''] = value.trim().split('.');
    const sign = whole.startsWith('-') ? -1 : 1;
    const digits = Math.abs(Number(whole)) * 100 + Number(fraction.padEnd(2, '0').slice(0, 2));
    return acc + sign * digits;
  }, 0);
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}
