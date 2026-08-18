/**
 * Desenvolvimento apontando para a API de PRODUÇÃO (`npm run start:remote`).
 *
 * A API não devolve headers de CORS para http://localhost:4200, então o
 * navegador não pode falar direto com ela em dev. As chamadas saem para um
 * caminho relativo e o dev-server do Angular faz o proxy (server-side, onde
 * CORS não se aplica) conforme `proxy.conf.json`.
 */
export const environment = {
  production: false,
  apiUrl: '/api-remote',
};
