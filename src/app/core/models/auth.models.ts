/**
 * Contratos de autenticação — espelham o Swagger da API (`/api/docs`).
 * Não inventar campos aqui: o shape veio da documentação real.
 */

/** Resposta de `GET /users/me`. */
export interface User {
  id: number;
  email: string;
  name: string;
  baseCurrency?: string;
  timezone?: string;
  emailVerifiedAt?: string | null;
  createdAt?: string;
}

/** Par de tokens devolvido por `POST /auth/refresh`. */
export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

/** Resposta de `POST /auth/login` e `POST /auth/register`. */
export interface AuthResponse extends AuthTokens {
  user: Pick<User, 'id' | 'email' | 'name'>;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload extends LoginPayload {
  name: string;
}

/** O que fica persistido no cliente. */
export interface AuthSession extends AuthTokens {
  user: Pick<User, 'id' | 'email' | 'name'>;
}
