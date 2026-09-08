import { Operation, UpdateOperationPayload } from '../../../core/models/portfolio.models';
import { sameDecimalText, toApiDecimal } from '../../../shared/format/decimal-input';
import { toId } from '../../../shared/format/id';
import { isProvento, movesCash } from './operation-fields';

/** O que o formulário de edição tem para oferecer, tudo como texto de campo. */
export interface OperationEditValue {
  quantity: string;
  unitPrice: string;
  fees: string;
  /** Em provento, é a DATA-EX. */
  operationDate: string;
  /** Só em provento: quando o dinheiro entrou. */
  paymentDate: string;
  notes: string;
  /** `''` é "nenhuma conta", e é o que vira `null` quando havia uma. */
  cashAccountId: string;
}

/**
 * Só compra e venda têm quantidade, preço e taxas.
 *
 * **A conta de caixa NÃO é mais governada por isto**: provento também a tem
 * desde a ponte do provento, e deixar o `isTrade` no comando faria a edição
 * de um dividendo mandar `cashAccountId: null` — ou melhor, sair do método
 * antes de olhar para a conta —, tornando a ponte do provento impossível de
 * corrigir pela tela.
 */
export function isTrade(operation: Operation): boolean {
  return operation.type === 'BUY' || operation.type === 'SELL';
}

/**
 * A data de PAGAMENTO gravada hoje, em `YYYY-MM-DD`, ou `''` se a operação
 * não toca no caixa.
 *
 * Ela vive na linha de caixa (`cashMovement.paidAt`), não na operação: a
 * operação guarda a data-ex. Sem movimento não há pagamento a mostrar.
 */
export function linkedPaymentDate(operation: Operation): string {
  return operation.cashMovement?.paidAt?.slice(0, 10) ?? '';
}

/** A conta de caixa vinculada hoje, ou `null` se a operação não toca no caixa. */
export function linkedAccountId(operation: Operation): number | null {
  return operation.cashMovement?.accountId ?? null;
}

/**
 * MONTA O CORPO POR DIFERENÇA — e é aqui que mora a armadilha desta feature.
 *
 * No `PATCH /operations/:id`, `null` em `fees`, `notes` ou `cashAccountId`
 * LIMPA o campo, e a AUSÊNCIA da chave é "não mexe". Um formulário que mande
 * tudo o que tem na mão a cada envio não está sendo redundante: ele está
 * mandando `cashAccountId: null` toda vez que o `select` de conta estiver
 * vazio, o que APAGA a transferência vinculada e muda o saldo da conta sem
 * que ninguém tenha pedido. É a mesma classe de erro que a ponte com o caixa
 * existe para eliminar, só que agora do lado do front.
 *
 * Então a regra é uma só, aplicada campo a campo: a chave entra no corpo
 * QUANDO O VALOR MUDOU, e não quando o campo existe.
 *
 * - Quantidade e preço: comparados por `sameDecimalText`, porque a API
 *   devolve com escala fixa (`"34.90000000"`) e o campo mostra `"34,9"`.
 *   Comparar as strings cruas mandaria os dois de volta em toda edição.
 * - Taxas: vazio vira `null` (zera) SÓ se havia taxa antes; vazio sobre
 *   vazio não manda nada.
 * - Observação: idem, com `trim`.
 * - Conta de caixa: `''` vira `null` (remove a ponte) só se havia conta.
 *   Trocar por outra manda o id novo; manter a mesma não manda nada.
 *
 * O corpo vazio (`{}`) é possível e é o certo: quem abriu, não mexeu e
 * salvou não pediu nada. Quem chama decide se vale a chamada.
 */
export function buildUpdatePayload(
  operation: Operation,
  value: OperationEditValue,
): UpdateOperationPayload {
  const payload: UpdateOperationPayload = {};

  if (value.operationDate && value.operationDate !== operation.operationDate.slice(0, 10)) {
    payload.operationDate = value.operationDate;
  }

  const notes = value.notes.trim();
  if (notes === '') {
    if (operation.notes !== null && operation.notes !== '') payload.notes = null;
  } else if (notes !== operation.notes) {
    payload.notes = notes;
  }

  // A data de pagamento só existe em provento, e ela NÃO segue a data-ex:
  // corrigir a data-ex diz em que dia o direito nasceu, e o dinheiro entrou
  // no dia em que entrou. Mandá-la junto por reflexo moveria o saldo de um
  // mês por causa de uma correção que não é sobre ele.
  if (isProvento(operation.type)) {
    const atual = linkedPaymentDate(operation);
    if (value.paymentDate && value.paymentDate !== atual) {
      payload.paymentDate = value.paymentDate;
    }
  }

  // A conta de caixa vale em compra, venda E provento. Antes da ponte do
  // provento este trecho vinha depois do `return` de `isTrade` — e deixá-lo
  // lá tornaria impossível criar, mover ou remover a ponte de um dividendo
  // pela tela, em silêncio: o campo apareceria e o corpo sairia sem ele.
  if (movesCash(operation.type)) {
    const current = linkedAccountId(operation);
    // O `<select>` devolve TEXTO; a operação traz NÚMERO. Sem `toId`, a
    // comparação é entre `"42"` e `42` e dá diferente SEMPRE — o corpo
    // passaria a carregar `cashAccountId` em toda edição, inclusive nas que
    // só mexem na quantidade. É o oposto do que este arquivo existe para
    // garantir, e o modo de falha é o pior possível: seletor vazio vira
    // `null`, e `null` APAGA a transferência vinculada.
    const chosen = toId(value.cashAccountId);
    if (chosen !== current) payload.cashAccountId = chosen;
  }

  // Fora de compra e venda, o resto do corpo não existe: mandar quantidade
  // num dividendo é 400 com a razão escrita, e a tela nem oferece os campos.
  // Sair aqui garante que eles também não vazem pelo payload.
  if (!isTrade(operation)) return payload;

  const quantity = toApiDecimal(value.quantity);
  if (quantity !== '' && !sameDecimalText(quantity, operation.quantity)) {
    payload.quantity = quantity;
  }

  const unitPrice = toApiDecimal(value.unitPrice);
  if (unitPrice !== '' && !sameDecimalText(unitPrice, operation.unitPrice)) {
    payload.unitPrice = unitPrice;
  }

  const fees = toApiDecimal(value.fees);
  if (fees === '') {
    if (operation.fees !== null) payload.fees = null;
  } else if (!sameDecimalText(fees, operation.fees)) {
    payload.fees = fees;
  }

  return payload;
}
