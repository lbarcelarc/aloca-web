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

/**
 * Corpo de `DELETE /users/me`. As duas provas cobrem falhas DIFERENTES, e por
 * isso uma não substitui a outra — a razão está no DTO da API:
 * `currentPassword` prova IDENTIDADE (um access token vazado não pode virar
 * destruição permanente) e `confirmation` prova INTENÇÃO, verificável no
 * SERVIDOR. Um booleano `confirmado: true` seria a versão fraca disso: um
 * front mal ligado o manda sem tela de confirmação nenhuma ter aparecido.
 */
export interface DeleteAccountPayload {
  currentPassword: string;
  /** O e-mail da própria conta, digitado. A API compara sem diferenciar caixa. */
  confirmation: string;
}

/**
 * O RECIBO de `DELETE /users/me`, e ele é o ÚNICO registro que sobra — não há
 * lixeira, não há desfazer e o usuário já não existe para perguntar depois.
 *
 * ⚠️ **`deleted` é `Record<string, number>` de propósito, e não uma união de
 * chaves conhecidas.** O tipo fechado seria mais bonito e faria a tela DESCARTAR
 * em silêncio uma tabela que a API passasse a apagar — num documento que é o
 * único registro do que saiu, perder uma linha é o pior defeito possível. A
 * tela renderiza toda chave que vier, com rótulo quando conhece e com o nome
 * cru quando não conhece.
 */
export interface AccountDeletionReceipt {
  deletedAt: string;
  user: { id: number; email: string; name: string };
  deleted: Record<string, number>;
  totalRows: number;
  answers: string;
  doesNotAnswer: string;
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
