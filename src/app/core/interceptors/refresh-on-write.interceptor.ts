import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs/operators';
import { CacheRegistry } from '../cache/server-cache';

/**
 * Rotas de escrita que NÃO invalidam nada, e a razão de cada uma.
 *
 * A lista é curta de propósito: ela é a exceção de um padrão que invalida por
 * padrão. Entrar aqui é uma decisão, e sair daqui não é — uma rota de escrita
 * nova, de uma feature que ainda não existe, já nasce coberta.
 */
const SEM_EFEITO_EM_CACHE = [
  // Sessão: nenhuma delas mexe em conta, categoria, corretora ou ativo — e no
  // login a lista sequer foi carregada ainda.
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/change-password',
  // Perfil: `PATCH /users/me` aceita só o nome — medido em 10/09/2026 —, e
  // nome de usuário não entra em conta, categoria, corretora nem ativo.
  // Sem esta linha, editar o nome recarregaria as QUATRO listas de raiz e
  // pagaria o cold start do Render para reconfirmar o que não mudou.
  '/users/me',
  // Simulação de resgate não grava: é cálculo, apesar de ser POST.
  '/simulate-redemption',
  // A conferência da importação não grava — a confirmação, que grava, não
  // está aqui, e é justamente ela que cria corretora e ativo novos.
  '/imports/b3/preview',
];

function invalidaCache(url: string): boolean {
  return !SEM_EFEITO_EM_CACHE.some((rota) => url.includes(rota));
}

/**
 * DEPOIS DE ESCREVER, O QUE ESTÁ EM MEMÓRIA É RECARREGADO — sem que a tela
 * precise pedir.
 *
 * O defeito que ele fecha: a lista de contas é um cache de raiz, lido por
 * telas que não a escreveram. Uma compra no cartão muda a dívida; um
 * pagamento de fatura muda os dois lados; uma operação com conta vinculada
 * muda o saldo; a confirmação de uma importação cria corretora e ativo. Nada
 * disso passava perto do `AccountsService`, e o número anterior continuava na
 * tela até um F5.
 *
 * Por que interceptor, e não uma chamada em cada serviço de escrita: o
 * interceptor vê TODA requisição, inclusive as de features que ainda não
 * foram escritas. É o único ponto do app onde "toda escrita" é uma
 * propriedade verificável, e não uma disciplina.
 *
 * Só a resposta de SUCESSO invalida — recarregar depois de um 400 seria
 * gastar a espera do cold start para reconfirmar o que não mudou. `GET` sai
 * antes de tudo, e é o que impede o laço: a recarga que o registro dispara é
 * uma leitura.
 */
export const refreshOnWriteInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.method === 'GET' || !invalidaCache(req.url)) return next(req);

  const caches = inject(CacheRegistry);

  return next(req).pipe(
    tap((event) => {
      if (event instanceof HttpResponse) caches.invalidateAll();
    }),
  );
};
