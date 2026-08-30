import { Injectable } from '@angular/core';

/**
 * Uma lista do servidor que este app mantém em memória entre telas.
 *
 * Existe porque cache em signal é conveniente e mentiroso na mesma medida: a
 * lista de contas carrega uma vez e é lida por telas que NÃO a escreveram —
 * Faturas mostra a dívida do cartão a partir dela, e a dívida muda a cada
 * compra, pagamento de fatura, operação com conta vinculada e transferência.
 */
export interface ServerCache {
  /**
   * Recarrega o que já estiver carregado, PRESERVANDO o recorte pedido por
   * último (`includeArchived`, por exemplo).
   *
   * Precisa ser no-op quando a lista nunca foi carregada: sem essa guarda, um
   * `POST /auth/login` dispararia a busca de contas antes de existir sessão.
   */
  refreshAfterWrite(): void;
}

/**
 * QUEM PRECISA SER RECARREGADO DEPOIS DE UMA ESCRITA — em um lugar só.
 *
 * A invalidação era manual e por chamada: três lugares no app inteiro
 * chamavam `list()` na mão depois de escrever, e todo o resto ficava com o
 * número anterior até alguém recarregar a página. Medido em 25/08/2026: logo
 * depois de salvar uma compra de R$ 1.200,00 em 12x, Faturas mostrava
 * "Dívida no cartão R$ 0,00" ao lado de uma fatura de R$ 100,00.
 *
 * Convenção não resolve isso, porque o defeito é de MEMÓRIA: quem escreve a
 * próxima feature precisa lembrar de uma linha que não tem nada a ver com o
 * que ele está fazendo, e o esquecimento não quebra teste nenhum — a tela
 * continua renderizando, só que um número velho.
 *
 * Aqui o padrão é invertido: TODA escrita bem-sucedida invalida TODOS os
 * caches registrados, e quem quiser exceção precisa escrevê-la
 * explicitamente (`refresh-on-write.interceptor.ts`). Esquecer passa a ser
 * seguro; o caro é o caso raro, não o comum.
 *
 * O preço é uma busca a mais por escrita, e só das listas que já estão
 * carregadas — a tela de lançamento tem contas e categorias em memória, e
 * não posições nem ativos.
 */
@Injectable({ providedIn: 'root' })
export class CacheRegistry {
  private readonly caches = new Set<ServerCache>();

  /** Chamado pelo próprio serviço no construtor: quem tem cache se anuncia. */
  register(cache: ServerCache): void {
    this.caches.add(cache);
  }

  /**
   * QUEM NÃO VIVE PARA SEMPRE PRECISA SAIR DA LISTA.
   *
   * Os primeiros caches eram todos `providedIn: 'root'` — nascem com o app e
   * morrem com ele, e sair daqui nunca fez sentido. O bloco de patrimônio de
   * Investimentos é o primeiro registrado por um COMPONENTE, e componente é
   * destruído: sem isto, cada visita a Investimentos deixaria mais um bloco
   * morto no registro, e toda escrita feita em qualquer outra tela dispararia
   * uma requisição por visita anterior — para atualizar uma tela que não
   * existe mais.
   */
  unregister(cache: ServerCache): void {
    this.caches.delete(cache);
  }

  invalidateAll(): void {
    for (const cache of this.caches) cache.refreshAfterWrite();
  }
}
