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

/**
 * Corpo de `PATCH /users/me`.
 *
 * ⚠️ **SÓ `name`.** Medido contra a API em 10/09/2026: `baseCurrency` e
 * `email` no corpo respondem 400 `property … should not exist`, e o DTO de lá
 * explica o porquê da moeda — ela não é formatação, é a moeda em que o ledger
 * inteiro já está denominado, e não existe câmbio em lugar nenhum do projeto.
 *
 * `timezone` a API ACEITA e este tipo não oferece, de propósito: varrida a
 * API, nada lê o campo — nem competência, nem fechamento de cartão, nem data
 * nenhuma —, e no front ele só aparece no `<dl>` de Ajustes. Campo editável
 * promete efeito; este não tem nenhum. É a mesma régua do "3 sem uso".
 */
export interface UpdateProfilePayload {
  name: string;
}

/** Corpo de `POST /auth/change-password`. A resposta é um par NOVO de tokens. */
export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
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
