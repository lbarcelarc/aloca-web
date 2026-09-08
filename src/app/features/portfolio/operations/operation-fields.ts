import { OperationType } from '../../../core/models/portfolio.models';

/**
 * Que campos cada tipo de operação usa — a fonte de verdade que faz o
 * formulário se adaptar.
 *
 * O formulário adiciona e remove controles conforme esta tabela, em vez de
 * escondê-los no template: campo escondido continuaria validando (formulário
 * inválido sem o usuário ver por quê) e ainda seria enviado no payload.
 *
 * `kind` decide o tipo no envio: a API declara `splitRatioFrom`/`splitRatioTo`
 * como number, enquanto quantidade e dinheiro são string com escala fixa.
 */
export interface OperationFieldSpec {
  name:
    | 'quantity'
    | 'unitPrice'
    | 'fees'
    | 'splitRatioFrom'
    | 'splitRatioTo'
    | 'bonusQuantity'
    | 'bonusCostValue'
    | 'totalAmount';
  label: string;
  hint?: string;
  required: boolean;
  kind: 'decimal' | 'ratio';
}

export const OPERATION_TYPE_LABELS: Record<OperationType, string> = {
  BUY: 'Compra',
  SELL: 'Venda',
  SPLIT: 'Desdobramento',
  REVERSE_SPLIT: 'Grupamento',
  BONUS: 'Bonificação',
  DIVIDEND: 'Dividendo',
  JCP: 'JCP',
};

export const OPERATION_TYPES: { value: OperationType; label: string }[] = (
  Object.keys(OPERATION_TYPE_LABELS) as OperationType[]
).map((value) => ({ value, label: OPERATION_TYPE_LABELS[value] }));

const NEGOCIACAO: OperationFieldSpec[] = [
  { name: 'quantity', label: 'Quantidade', required: true, kind: 'decimal' },
  { name: 'unitPrice', label: 'Preço unitário', required: true, kind: 'decimal' },
  {
    name: 'fees',
    label: 'Taxas e corretagem',
    hint: 'Opcional. Entra no custo da posição.',
    required: false,
    kind: 'decimal',
  },
];

const PROPORCAO: OperationFieldSpec[] = [
  {
    name: 'splitRatioFrom',
    label: 'De',
    hint: 'Desdobramento 1:2 tem "de" 1 e "para" 2.',
    required: true,
    kind: 'ratio',
  },
  { name: 'splitRatioTo', label: 'Para', required: true, kind: 'ratio' },
];

/**
 * ⚠️ O RÓTULO DA DATA, POR TIPO — E ELE É A ÚNICA DEFESA CONTRA UM ERRO
 * SILENCIOSO.
 *
 * `operationDate` significa coisas diferentes conforme o tipo, e a API não
 * tem como perceber a diferença: é a mesma string de data, no mesmo campo,
 * aceita pelo mesmo validador. Em compra e venda é o dia do negócio; em
 * dividendo e JCP é a **DATA-EX** — o dia em que o direito nasceu e o preço
 * do papel caiu —, e NÃO o dia em que o dinheiro entrou na conta.
 *
 * Um formulário que continue dizendo "Data em que aconteceu" colhe a data de
 * PAGAMENTO no campo da data-ex. Nada falha, nada avisa, nenhum teste quebra:
 * o efeito aparece três telas adiante, no ganho do mês, que passa a descontar
 * o provento num mês em que a queda de preço não aconteceu — e sai MAIOR do
 * que foi. É exatamente o erro que a ponte do provento existe para consertar.
 *
 * Por isso o rótulo mora numa TABELA, ao lado de `OPERATION_FIELDS`, e não
 * escrito no template: são duas telas (registrar e corrigir), e um rótulo
 * escrito duas vezes é um rótulo que vai divergir.
 */
export interface OperationDateSpec {
  name: 'operationDate' | 'paymentDate';
  label: string;
  hint?: string;
  required: boolean;
}

const DATA_DO_NEGOCIO: OperationDateSpec[] = [
  { name: 'operationDate', label: 'Data em que aconteceu', required: true },
];

const DATAS_DO_PROVENTO: OperationDateSpec[] = [
  {
    name: 'operationDate',
    label: 'Data-ex',
    hint:
      'O dia em que o papel passou a ser negociado SEM direito ao provento — ' +
      'é quando o preço cai. Não é o dia em que o dinheiro caiu na conta.',
    required: true,
  },
  {
    name: 'paymentDate',
    label: 'Data do pagamento',
    hint:
      'Quando o dinheiro entrou na conta. Em branco, vale a data-ex. As duas ' +
      'podem cair em meses diferentes, e isso está certo: o rendimento do mês ' +
      'conta na data-ex, e o saldo da conta muda no pagamento.',
    required: false,
  },
];

export const OPERATION_DATES: Record<OperationType, OperationDateSpec[]> = {
  BUY: DATA_DO_NEGOCIO,
  SELL: DATA_DO_NEGOCIO,
  SPLIT: DATA_DO_NEGOCIO,
  REVERSE_SPLIT: DATA_DO_NEGOCIO,
  BONUS: DATA_DO_NEGOCIO,
  DIVIDEND: DATAS_DO_PROVENTO,
  JCP: DATAS_DO_PROVENTO,
};

/** Provento: os dois tipos que creditam dinheiro NOVO no caixa. */
export function isProvento(type: OperationType): boolean {
  return type === 'DIVIDEND' || type === 'JCP';
}

/**
 * Os tipos que podem mexer no caixa. Split, grupamento e bonificação mudam a
 * quantidade de cotas e não movem dinheiro — a API os recusa com 400.
 */
export function movesCash(type: OperationType): boolean {
  return type === 'BUY' || type === 'SELL' || isProvento(type);
}

export const OPERATION_FIELDS: Record<OperationType, OperationFieldSpec[]> = {
  BUY: NEGOCIACAO,
  SELL: NEGOCIACAO,
  SPLIT: PROPORCAO,
  REVERSE_SPLIT: PROPORCAO,
  BONUS: [
    { name: 'bonusQuantity', label: 'Cotas recebidas', required: true, kind: 'decimal' },
    {
      name: 'bonusCostValue',
      label: 'Custo agregado',
      hint: 'Opcional. Em geral zero — bonificação costuma não ter custo.',
      required: false,
      kind: 'decimal',
    },
  ],
  DIVIDEND: [
    {
      name: 'totalAmount',
      label: 'Valor recebido',
      hint: 'O valor LÍQUIDO que caiu na conta, como aparece no extrato.',
      required: true,
      kind: 'decimal',
    },
  ],
  JCP: [
    {
      name: 'totalAmount',
      label: 'Valor recebido',
      // O JCP tem 15% retidos na fonte, então o creditado já é líquido. Pedir
      // o bruto seria pedir um número que o extrato não mostra.
      hint: 'O valor LÍQUIDO que caiu na conta, já com os 15% de imposto descontados.',
      required: true,
      kind: 'decimal',
    },
  ],
};

/** Texto de apoio por tipo, exibido acima dos campos específicos. */
export const OPERATION_TYPE_HINTS: Partial<Record<OperationType, string>> = {
  SELL: 'A venda é recusada se ultrapassar a custódia disponível nesse custodiante.',
  SPLIT: 'Desdobramento aumenta a quantidade e reduz o preço médio na mesma proporção.',
  REVERSE_SPLIT: 'Grupamento reduz a quantidade e aumenta o preço médio.',
  BONUS: 'Bonificação não conta como aporte novo.',
  DIVIDEND:
    'Provento é dinheiro que sai da carteira e entra no seu caixa: informe a data-ex, ' +
    'que é quando o preço do papel caiu.',
  JCP:
    'Provento é dinheiro que sai da carteira e entra no seu caixa: informe a data-ex, ' +
    'que é quando o preço do papel caiu.',
};
