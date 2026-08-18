# Aloca Web

## Contexto

Frontend Angular da plataforma Aloca — gestão financeira pessoal. Consome a API do
repositório `aloca-api`, que está completa e em produção.

A API cobre: autenticação, fluxo de caixa (transações, parcelamento, orçamento),
carteira de investimentos (ativos, custodiantes, operações, posições, renda fixa),
múltiplas carteiras (potes de patrimônio), apuração completa de IR brasileiro,
rebalanceamento, metas financeiras, projeção patrimonial, Monte Carlo, AI Insights
e auditoria.

Este repositório está vazio — nada foi construído ainda.

## API

- **Produção:** `https://aloca-api.onrender.com`
- **Documentação:** `/api/docs` (Swagger) — é a fonte de verdade dos contratos.
  Consulte antes de assumir o shape de qualquer resposta.
- **Local:** `http://localhost:3000` quando a API roda na máquina.

**Cold start:** a API roda no free tier do Render e hiberna após ~15 minutos de
inatividade. A primeira requisição depois disso pode levar 50 segundos ou mais.
O front precisa de estados de carregamento que tolerem isso — spinner que não
desiste em 5 segundos, e idealmente uma mensagem explicando a demora na primeira
chamada da sessão.

**CORS:** a API só aceita origens declaradas na variável `CORS_ORIGIN` dela. Ao
publicar no Vercel, o domínio precisa ser adicionado lá, senão o front quebra com
erro de CORS.

## Stack

- Angular (standalone components, sem NgModules)
- Angular Signals para estado (sem NgRx — projeto solo não justifica o boilerplate)
- Lazy loading por feature
- ngx-charts ou ApexCharts para gráficos (projeção, Monte Carlo, alocação)
- HttpClient com interceptor de autenticação (JWT)

## Organização de pastas

```
src/app/
├── core/               # auth guard, interceptors HTTP, serviços singleton
├── shared/             # componentes reutilizáveis (cards, gráficos, tabelas)
├── features/
│   ├── auth/            # login e registro
│   ├── dashboard/       # patrimônio, composição por classe
│   ├── cash-flow/       # transações, parcelas, orçamento
│   ├── portfolio/       # ativos, custodiantes, operações, posições
│   ├── fixed-income/    # aplicações de renda fixa, simulação de resgate
│   ├── wallets/         # carteiras (potes de patrimônio)
│   ├── goals/           # metas financeiras
│   ├── tax-report/      # apuração de IR mensal e anual, exportação CSV
│   ├── rebalance/       # metas de alocação e simulação de aporte
│   ├── projection/      # projeção patrimonial + Monte Carlo
│   └── settings/
├── state/               # signals compartilhados de estado global
└── app.routes.ts        # lazy loading por feature
```

## Formatação de valores — importante

A API já devolve todo valor monetário como **string com escala fixa**, resolvida
por tipo de campo (dinheiro com 2 casas, quantidade de ativo com 8, taxas com 4).
Isso foi padronizado deliberadamente no backend para que o front não precise
adivinhar formato.

Consequências práticas:

- O front **apresenta**, nunca converte nem arredonda. Nunca faça `parseFloat` para
  exibir — a string já está no formato correto e converter para `number` introduz
  erro de ponto flutuante.
- Formate para exibição em BRL com `Intl.NumberFormat` ou pipe dedicado, a partir da
  string recebida.
- Alguns campos vêm com mais casas do que faz sentido exibir (ex: `avgPrice` de
  cripto vem como `"200000.00000000"`). Exibir com casas significativas é decisão do
  front; a API continua devolvendo o valor exato de propósito.

## Convenções de código

- Componentes standalone, sem `NgModule`.
- Cada feature carrega sob demanda via lazy loading nas rotas.
- Estado local de componente com `signal()`; estado compartilhado entre features em
  `state/`, também via signals (`computed`, `effect` quando necessário).
- Toda chamada HTTP passa pelo interceptor de auth (`core/interceptors/`), que injeta
  o JWT e trata 401 redirecionando para login.
- A API usa access token de curta duração e refresh token rotacionado (uso único).
  O interceptor precisa tratar a renovação, e não reutilizar um refresh token já
  consumido.
- Erros de validação da API são retornados por campo (class-validator) e devem ser
  exibidos de forma específica no formulário, não como mensagem genérica.
- Gráficos de projeção e Monte Carlo devem exibir as premissas usadas (retorno
  esperado, volatilidade, número de cenários) visíveis na tela. A API devolve isso
  num bloco `assumptions` justamente para não ficarem escondidas.

## Regras de produto que a UI precisa respeitar

- **O rebalanceamento nunca sugere vendas.** Alertas de concentração são
  informativos; não ofereça ação de venda a partir deles.
- **Carteira é organizacional, custodiante é fato.** Transferir uma posição entre
  carteiras não é evento financeiro — a UI não deve sugerir que gera imposto ou
  movimenta dinheiro.
- **Uma posição (ativo + custodiante) pertence a uma carteira só.** Não ofereça
  interface para dividir a mesma posição entre carteiras — a API recusa.
- **Meta atingida não regride.** Se o patrimônio cair depois, a meta continua
  atingida; a UI deve refletir isso, não recalcular.
- **Relatório fiscal é apoio, não declaração.** Deixe claro na tela que o cálculo é
  uma estimativa para conferência, não substitui a apuração oficial.

## Pendências de backend

Limitações da API que a UI hoje contorna ou declara na tela. A correção
adequada é no `aloca-api`; enquanto não sai, a tela diz o que não tem em vez de
inventar.

- **Não existe patrimônio por carteira.** `GET /wallets` devolve só
  `{id, name, isDefault}`, e nenhum outro endpoint agrega valor por carteira
  (`/ai-insights/summary` traz `totalPatrimony`, mas da conta inteira). A tela
  de carteiras mostra a composição (quantas posições, quantas aplicações) e o
  custo de cada posição vindo pronto da API, e declara que o total ainda não
  está disponível — somar os valores no front seria cálculo financeiro, que
  este projeto não faz. **Correção adequada: `GET /wallets` devolver o total
  por carteira, na mesma base de custo que a API já usa em `totalPatrimony`.**

- **Não há como mover uma aplicação de renda fixa entre carteiras.**
  `CreateApplicationDto` aceita `walletId` na criação, mas não existe `PATCH` de
  aplicação, e `POST /wallets/transfer-position` só serve para posições
  (ativo + custodiante). Consequência: uma carteira que recebeu uma aplicação
  ativa **não pode mais ser esvaziada** — e portanto nunca pode ser excluída,
  já que `DELETE /wallets/{id}` recusa com 409 enquanto houver conteúdo. O
  cadastro de renda fixa avisa que a escolha da carteira é definitiva, e a tela
  da carteira explica a limitação. **Correção adequada: um endpoint para
  reatribuir a carteira de uma aplicação.**

## Não fazer

- Não usar NgRx neste estágio (reavaliar só se o estado ficar genuinamente complexo).
- Não fazer nenhum cálculo financeiro no front — preço médio, IR, rebalanceamento e
  projeção são responsabilidade exclusiva da API. O front só exibe o que recebe.
- Não converter valores monetários para `number`.
- Não chamar nenhuma API externa diretamente (cotação, câmbio, LLM) — tudo passa
  pelo backend.
- Não commitar chaves ou segredos. A URL da API vai em `environment.ts` /
  `environment.prod.ts`, nunca hardcoded nos componentes.
