import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import { RequestStatusService } from './request-status.service';

/**
 * HÁ O QUE PERDER SE A PÁGINA RECARREGAR AGORA?
 *
 * Existe para uma decisão só: a recarga da versão nova pode acontecer sozinha
 * ou precisa de confirmação. A resposta errada para menos é chata (a faixa
 * fica na tela sem motivo); a resposta errada para mais joga fora trabalho de
 * quem estava no meio de alguma coisa.
 *
 * ---
 * POR QUE NÃO É UMA LISTA DE TELAS
 *
 * A saída óbvia seria enumerar: "importação, formulário de lançamento,
 * correção de operação…". Ela funciona no dia em que é escrita e apodrece na
 * primeira tela nova — e o esquecimento é SILENCIOSO, porque nada quebra:
 * a tela nova simplesmente passa a perder trabalho de vez em quando.
 *
 * As três provas abaixo são propriedades do DOM e da interação, não uma
 * lista. Tela nova entra coberta sem escrever uma linha aqui:
 *
 * 1. **Diálogo aberto** — `app-modal` é o único componente de diálogo do app;
 *    se ele está no DOM, alguém abriu alguma coisa que não terminou.
 * 2. **Formulário sujo** — o Angular marca `ng-dirty` no próprio `<form>` de
 *    todo formulário reativo assim que um controle muda. Não há registro a
 *    fazer: é o framework quem aplica.
 * 3. **Interação desde a última navegação** — cobre o que NÃO mora em
 *    formulário. É o caso da importação da B3: o preview e o mapeamento de
 *    corretoras vivem em signals, não em controles de formulário, e nenhuma
 *    das duas provas acima os enxerga. Mas para chegar até ali foi preciso
 *    escolher um arquivo, e escolher arquivo é `change`. A escuta é no
 *    documento, em captura, e o contador zera a cada `NavigationEnd`: mudar
 *    de tela é o momento em que o trabalho anterior ou foi salvo ou foi
 *    abandonado.
 *
 * A quarta prova é de rede, não de tela: **escrita em voo**. Um clique em
 * "Pagar" não digita nada e não abre diálogo, então as três primeiras não o
 * veem — e recarregar no meio do `POST` deixaria a pessoa sem saber se pagou.
 *
 * O conservadorismo é assimétrico de propósito: qualquer prova positiva
 * BLOQUEIA. Errar bloqueando custa uma faixa a mais na tela; errar liberando
 * custa o que a pessoa digitou.
 */
@Injectable({ providedIn: 'root' })
export class UnsavedWorkService {
  private readonly document = inject(DOCUMENT);
  private readonly requests = inject(RequestStatusService);
  private readonly router = inject(Router);

  /** Houve `input`/`change` desde a última navegação. */
  private readonly interacted = signal(false);

  constructor() {
    // Captura: pega o evento mesmo que alguém pare a propagação no caminho.
    // `input` e `change` são os dois que qualquer controle dispara — inclusive
    // `<input type="file">`, que é como a importação da B3 começa.
    for (const tipo of ['input', 'change'] as const) {
      this.document.addEventListener(tipo, () => this.interacted.set(true), { capture: true });
    }

    this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => this.interacted.set(false));
  }

  /**
   * As quatro provas. Qualquer uma verdadeira significa "não recarregue
   * sozinho".
   *
   * Devolve o MOTIVO em vez de um booleano: quando alguém for investigar por
   * que a faixa não sumiu sozinha, a resposta precisa estar disponível sem
   * reconstruir o estado.
   */
  reason(): 'dialogo' | 'formulario' | 'interacao' | 'escrita' | null {
    if (this.document.querySelector('app-modal')) return 'dialogo';
    if (this.document.querySelector('form.ng-dirty')) return 'formulario';
    if (this.requests.hasPendingWrite()) return 'escrita';
    if (this.interacted()) return 'interacao';
    return null;
  }

  has(): boolean {
    return this.reason() !== null;
  }
}
