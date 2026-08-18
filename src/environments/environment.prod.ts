/**
 * Ambiente de produção (build da Vercel).
 * Lembrete: o domínio publicado precisa constar no CORS_ORIGIN da API,
 * senão o front quebra com erro de CORS.
 */
export const environment = {
  production: true,
  apiUrl: 'https://aloca-api.onrender.com',
};
