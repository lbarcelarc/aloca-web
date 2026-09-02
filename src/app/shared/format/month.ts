/**
 * O mês é o estado que várias telas compartilham — transações, orçamento e o
 * relatório fiscal mensal —, e ele vive na URL (`?month=2026-08`) para
 * sobreviver a F5 e a troca de aba.
 *
 * Tudo aqui é manipulação de calendário, não de dinheiro: nenhuma função deste
 * arquivo toca em valor monetário.
 */

/** Mês corrente no fuso local, no formato `YYYY-MM`. */
export function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** Aceita apenas `YYYY-MM` com mês entre 01 e 12. */
export function isValidMonth(value: string | null | undefined): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** Normaliza o que veio da URL, caindo no mês corrente se for lixo. */
export function safeMonth(value: string | null | undefined): string {
  return isValidMonth(value) ? value : currentMonth();
}

/**
 * A API espera um dia qualquer do mês desejado e normaliza para o dia 1;
 * mandamos o dia 1 explicitamente.
 */
export function toApiMonth(month: string): string {
  return `${month}-01`;
}

/** `YYYY-MM-DD` (ou ISO completo) → `YYYY-MM`. */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

/** Desloca o mês em N posições, sem passar por `Date` (evita surpresa de fuso). */
export function shiftMonth(month: string, delta: number): string {
  const [year, position] = month.split('-').map(Number);
  const zeroBased = year * 12 + (position - 1) + delta;
  return `${Math.floor(zeroBased / 12)}-${String((zeroBased % 12) + 1).padStart(2, '0')}`;
}

/** Rótulo humano: `2026-08` → "agosto de 2026". */
/**
 * "Set 26" — o rótulo CURTO, para régua de pílulas.
 *
 * `monthLabel` devolve "Setembro de 2026", que numa pílula quebra em duas
 * linhas: medido em 02/09/2026, a faixa de meses de Faturas ocupava duas
 * fileiras onde o redesign usa uma. Ele continua sendo o rótulo por extenso
 * onde há espaço — em cabeçalho, em frase e no seletor de mês.
 *
 * ⚠️ O ano vai com DOIS dígitos, como no redesign ("Set 26"). Numa régua em
 * que todos os itens são do mesmo par de anos, os dois primeiros dígitos não
 * distinguem nada e custam a quebra de linha.
 */
export function shortMonthLabel(month: string): string {
  const [year, position] = month.split('-').map(Number);
  const mes = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, position - 1, 1)))
    .replace('.', '');
  return `${mes.charAt(0).toUpperCase()}${mes.slice(1)} ${String(year).slice(-2)}`;
}

export function monthLabel(month: string): string {
  const [year, position] = month.split('-').map(Number);
  const label = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, position - 1, 1)));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Data `YYYY-MM-DD` formatada como `dd/mm`, sem reinterpretar fuso. */
export function shortDate(date: string): string {
  const [, month, day] = date.slice(0, 10).split('-');
  return `${day}/${month}`;
}

/** Data `YYYY-MM-DD` formatada como `dd/mm/aaaa`, sem reinterpretar fuso. */
export function fullDate(date: string): string {
  const [year, month, day] = date.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}
