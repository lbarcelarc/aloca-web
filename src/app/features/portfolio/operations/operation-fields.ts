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
  DIVIDEND: [{ name: 'totalAmount', label: 'Valor recebido', required: true, kind: 'decimal' }],
  JCP: [{ name: 'totalAmount', label: 'Valor recebido', required: true, kind: 'decimal' }],
};

/** Texto de apoio por tipo, exibido acima dos campos específicos. */
export const OPERATION_TYPE_HINTS: Partial<Record<OperationType, string>> = {
  SELL: 'A venda é recusada se ultrapassar a custódia disponível nesse custodiante.',
  SPLIT: 'Desdobramento aumenta a quantidade e reduz o preço médio na mesma proporção.',
  REVERSE_SPLIT: 'Grupamento reduz a quantidade e aumenta o preço médio.',
  BONUS: 'Bonificação não conta como aporte novo.',
};
