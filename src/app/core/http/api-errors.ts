import { HttpErrorResponse } from '@angular/common/http';

/**
 * A API devolve erro de validação do class-validator como um array de frases
 * em inglês, sem indicar o campo separadamente:
 *
 *   { "message": ["email must be an email", "password must be longer than or
 *     equal to 8 characters"], "error": "Bad Request", "statusCode": 400 }
 *
 * Cada frase começa pelo nome da propriedade, então dá para associá-la ao
 * controle do formulário pelo prefixo. O que não casar com nenhum campo
 * conhecido vira erro geral do formulário — nunca é descartado em silêncio.
 */
export interface ParsedApiError {
  /** Mensagens por nome de campo do formulário. */
  fields: Record<string, string[]>;
  /** Mensagens sem campo identificável, para o bloco geral do formulário. */
  general: string[];
}

const EMPTY: ParsedApiError = { fields: {}, general: [] };

/** Traduções das regras mais comuns do class-validator. */
function translate(rule: string, field: string): string {
  const min = /^must be longer than or equal to (\d+) characters?$/.exec(rule);
  if (min) return `Deve ter no mínimo ${min[1]} caracteres.`;

  const max = /^must be shorter than or equal to (\d+) characters?$/.exec(rule);
  if (max) return `Deve ter no máximo ${max[1]} caracteres.`;

  if (rule === 'must be an email') return 'Informe um e-mail válido.';
  if (rule === 'should not be empty') return 'Campo obrigatório.';
  if (rule === 'must be a string') return 'Valor inválido.';

  // Parte da API já valida em português, com a frase inteira pronta:
  //   "contractedRate deve ser um percentual válido, ex: \"13.65\""
  // Aí prefixar o nome do campo de novo só atrapalharia — a frase entra como
  // veio, só com a inicial maiúscula.
  if (/^(deve|não|informe|use|escolha)\b/i.test(rule)) {
    return rule.charAt(0).toUpperCase() + rule.slice(1);
  }

  // Regra ainda não mapeada: mostra a frase da API em vez de engolir o erro.
  return `${field} ${rule}`;
}

/**
 * Extrai erros por campo de uma resposta de erro da API.
 *
 * @param knownFields nomes dos controles do formulário, usados para casar o
 *                    prefixo de cada mensagem.
 */
export function parseApiError(error: unknown, knownFields: readonly string[] = []): ParsedApiError {
  if (!(error instanceof HttpErrorResponse)) return EMPTY;

  // Falha de rede/CORS: `status` 0, sem corpo útil.
  if (error.status === 0) {
    return {
      fields: {},
      general: ['Não foi possível conectar. Verifique sua internet e tente novamente.'],
    };
  }

  const body = error.error as { message?: unknown; field?: unknown } | null;

  /**
   * O 409 DIZ QUAL CAMPO ERROU, e a tela deixa de adivinhar.
   *
   * Aqui havia, em `accounts.component.ts`, uma heurística de redação:
   * `message.includes('saldo inicial') ? 'initialBalance' : 'name'`. Ela
   * funcionava, e era a mesma dependência que já falhou duas vezes nesta
   * base — com o agravante de que o modo de falha não é uma frase pela
   * metade, é o erro pendurado no campo ERRADO.
   *
   * `field` vem no corpo desde 31/08/2026, e `null` é resposta legítima:
   * num DELETE não há input para apontar. Nesse caso a mensagem vai para o
   * balde geral, que é onde ela já aparecia.
   */
  const field = typeof body?.field === 'string' ? body.field : null;
  const raw = body?.message;
  const messages = Array.isArray(raw)
    ? raw.filter((m): m is string => typeof m === 'string')
    : typeof raw === 'string'
      ? [raw]
      : [];

  if (messages.length === 0) {
    return { fields: {}, general: ['Erro inesperado. Tente novamente.'] };
  }

  const result: ParsedApiError = { fields: {}, general: [] };

  // Campo declarado pela API ganha da inferência por prefixo: um é
  // contrato, o outro é convenção de escrita do class-validator.
  if (field) {
    result.fields[field] = messages.slice();
    return result;
  }

  for (const message of messages) {
    const prefixado = knownFields.find((f) => message.startsWith(`${f} `));
    if (prefixado) {
      const rule = message.slice(prefixado.length + 1);
      (result.fields[prefixado] ??= []).push(translate(rule, prefixado));
    } else {
      result.general.push(message);
    }
  }

  return result;
}
