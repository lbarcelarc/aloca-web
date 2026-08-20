/**
 * Desenvolvimento apontando para a API de PRODUÇÃO (`npm run start:remote`).
 *
 * As chamadas saem para um caminho relativo e o dev-server do Angular faz o
 * proxy (server-side, onde CORS não se aplica) conforme `proxy.conf.json`.
 *
 * O proxy existe para não depender do CORS_ORIGIN da API — que é variável de
 * ambiente do Render e pode mudar sem aviso. Conferido em 20/08/2026: hoje ela
 * inclui `http://localhost:4200`, então a chamada direta funcionaria; o dia em
 * que alguém tirar o localhost dessa lista, este modo continua de pé.
 *
 * Em produção não há proxy: o build usa `environment.prod.ts` e o navegador
 * chama a API direto, então ali o CORS_ORIGIN precisa listar o domínio do site.
 */
export const environment = {
  production: false,
  apiUrl: '/api-remote',
};
