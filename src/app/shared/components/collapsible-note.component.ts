import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

const PREFIXO = 'aloca.nota.';

/**
 * A RESSALVA QUE A PESSOA PODE FECHAR DEPOIS DE LER.
 *
 * ⚠️ **O problema que ela resolve foi medido, e é o custo da maior qualidade
 * deste app.** A tela diz, para cada número, o que ele NÃO responde — e isso
 * é raro e é certo. Mas a ressalva é permanente: no card de Investimentos,
 * 403px de altura com 67px de número e **142px de prosa em volta**. O que se
 * lê todo dia deixa de ser lido, e uma ressalva que ninguém lê protege menos
 * que uma que se pode fechar.
 *
 * ⚠️ **A DISTINÇÃO QUE DECIDE O QUE ENTRA AQUI — e ela não é sobre tamanho.**
 *
 *   - O que descreve o estado DESTE dado **fica sempre**: cobertura parcial do
 *     CDI, "sem cotação", mês capturado, evento corporativo suspeito. Muda com
 *     os dados, e fechá-la esconderia um fato do mês.
 *   - O que explica a REGRA GERAL pode recolher: por que provento não entra no
 *     ganho, o que a base a custo não responde. Vale sempre, e por isso se
 *     aprende uma vez.
 *
 * Pôr uma ressalva do primeiro tipo aqui seria transformar informação do dia
 * em rodapé, que é exatamente o defeito oposto.
 *
 * ⚠️ **NASCE ABERTA, e isso é o contrato.** Nada é escondido de quem ainda não
 * leu: ela aparece inteira até a pessoa fechá-la, e só então passa a abrir
 * recolhida. O resumo continua NOMEANDO o assunto — recolhida ela vira uma
 * linha, nunca ausência —, e é `<details>` nativo, então busca na página,
 * leitor de tela e teclado funcionam sem nada escrito aqui.
 *
 * ⚠️ **`localStorage` num try/catch, e o padrão é ABERTO.** Em aba anônima ou
 * com dados de site bloqueados o acesso ESTOURA, e o certo no erro é mostrar
 * a ressalva — errar mostrando custa uma linha, errar escondendo custa a
 * ressalva. É preferência por leitor e por aparelho, que é justamente o que
 * o `localStorage` serve bem.
 */
@Component({
  selector: 'app-collapsible-note',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './collapsible-note.component.html',
  styleUrl: './collapsible-note.component.scss',
})
export class CollapsibleNoteComponent {
  /** Chave de persistência. Estável: mudá-la reabre a nota para todo mundo. */
  readonly key = input.required<string>();
  /** O que a nota diz quando está recolhida. Nomeia o assunto, não o resume. */
  readonly summary = input.required<string>();

  private readonly fechada = signal<boolean | null>(null);

  protected readonly aberta = computed(() => {
    const escolha = this.fechada();
    if (escolha !== null) return !escolha;
    return !this.leu();
  });

  protected alterna(event: Event): void {
    const aberta = (event.target as HTMLDetailsElement).open;
    this.fechada.set(!aberta);
    this.grava(!aberta);
  }

  private leu(): boolean {
    try {
      return localStorage.getItem(PREFIXO + this.key()) === 'fechada';
    } catch {
      return false;
    }
  }

  private grava(fechada: boolean): void {
    try {
      if (fechada) localStorage.setItem(PREFIXO + this.key(), 'fechada');
      else localStorage.removeItem(PREFIXO + this.key());
    } catch {
      // Sem storage a preferência vale só nesta sessão, que é o suficiente.
    }
  }
}
