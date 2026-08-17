# Aloca Web

## Contexto

Frontend Angular da plataforma Aloca — gestão financeira pessoal (fluxo de caixa,
carteira de investimentos, apuração de IR, rebalanceamento, projeção patrimonial).
Consome a API do repositório `aloca-api`. Hospedado gratuitamente na Vercel.

## Stack

- Angular (standalone components, sem NgModules)
- Angular Signals para estado (sem NgRx — projeto solo não justifica o boilerplate)
- Lazy loading por feature
- ngx-charts ou ApexCharts para gráficos (projeção, Monte Carlo, alocação)
- HttpClient com interceptor de autenticação (JWT)

## Organização de pastas

```
src/app/
├── core/              # auth guard, interceptors HTTP, serviços singleton
├── shared/             # componentes reutilizáveis (cards, gráficos, tabelas)
├── features/
│   ├── dashboard/
│   ├── cash-flow/       # fluxo de caixa: transações, parcelas, orçamento
│   ├── portfolio/        # carteira: ativos, operações, custódia
│   ├── tax-report/       # apuração de IR, relatório anual
│   ├── rebalance/         # smart rebalance
│   ├── projection/        # projeção patrimonial + Monte Carlo
│   └── settings/
├── state/               # signals compartilhados de estado global
└── app.routes.ts         # lazy loading por feature
```

## Convenções de código

- Componentes standalone, sem `NgModule`.
- Cada feature carrega sob demanda via lazy loading nas rotas.
- Estado local de componente com `signal()`; estado compartilhado entre
  features em `state/` também via signals (`computed`, `effect` quando necessário).
- Todo valor monetário exibido formatado em BRL (`Intl.NumberFormat` ou pipe
  dedicado) — nunca concatenar string manualmente.
- Toda chamada HTTP passa pelo interceptor de auth (`core/interceptors/`), que
  injeta o JWT e trata erro 401 redirecionando para login.
- Gráficos de projeção e Monte Carlo devem expor as premissas usadas (período,
  retorno esperado, volatilidade) visíveis na UI, nunca escondidas.

## Integração com a API

- Base URL da API via variável de ambiente (`environment.ts` / `environment.prod.ts`),
  nunca hardcoded.
- Nenhuma chamada direta a APIs externas de cotação/câmbio a partir do front —
  tudo passa pelo backend (`aloca-api`), que já cacheia via Redis.
- Erros de validação retornados pela API (DTOs) devem ser exibidos de forma
  específica por campo, não como mensagem genérica.

## Não fazer

- Não usar NgRx neste estágio do projeto (reavaliar só se o estado ficar
  genuinamente complexo, com múltiplas fontes assíncronas cruzadas).
- Não fazer cálculo financeiro (preço médio, IR, rebalanceamento) no front —
  isso é responsabilidade exclusiva da API. O front só exibe o que recebe.
- Não commitar `environment.prod.ts` com URLs ou chaves sensíveis expostas
  além do necessário para uma SPA pública.
