import { Injectable, signal } from '@angular/core';

/**
 * Supressão do botão flutuante por uma tela que já oferece a MESMA ação.
 *
 * O botão flutuante é a forma MÓVEL da ação principal — é o que a rota
 * `quickAddApplies` decide. O problema é que "a tela oferece a ação" não é
 * propriedade da rota: em Lançamentos, o estado vazio oferece "Novo
 * lançamento" no meio da página, e aí a mesma ação aparecia duas vezes no
 * mesmo campo de visão, uma delas flutuando por cima do cartão que continha a
 * outra. Medido em 500px: cabeçalho em y 268, cartão em y 517, flutuante em
 * y 595, todos dentro de uma janela de 723.
 *
 * Por que um signal e não mais uma condição em `quickAddApplies`: a casca não
 * sabe — e não deve saber — se a lista de uma feature veio vazia. Quem sabe é
 * a tela, e ela declara.
 *
 * A supressão é SEMPRE temporária e some ao sair da tela: quem chama
 * `suppress()` precisa devolver com `release()` ao destruir, senão o botão
 * desaparece do app inteiro.
 */
@Injectable({ providedIn: 'root' })
export class QuickAddState {
  private readonly suppressed = signal(false);
  readonly isSuppressed = this.suppressed.asReadonly();

  suppress(): void {
    this.suppressed.set(true);
  }

  release(): void {
    this.suppressed.set(false);
  }
}
