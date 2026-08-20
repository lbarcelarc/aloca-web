/**
 * Resposta do `GET /ai-insights/summary?includeInsight=true` — hoje usada
 * SÓ pelo texto interpretativo.
 *
 * Este endpoint devolve também os números, num invólucro `data`, mas eles
 * deixaram de ser a fonte da tela: quem os traz é `GET /dashboard/summary`.
 * O módulo `ai-insights` será removido da API, e o dia em que isso
 * acontecer este arquivo é apagado junto com o bloco de leitura — sem que os
 * números da tela sintam.
 *
 * Por isso o tipo declara apenas o que a tela consome. `data` fica como
 * `unknown`: existe na resposta, e declarar seu formato aqui de novo
 * convidaria alguém a voltar a ler os números daqui.
 */
export interface InsightsSummary {
  /** Texto do LLM. Ausente ou `null` quando a geração falha. */
  insight?: string | null;
  generatedAt?: string;
  data?: unknown;
}
