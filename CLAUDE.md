# Aloca Web

## Contexto

Frontend Angular da plataforma Aloca — gestão financeira pessoal. Consome a API do
repositório `aloca-api`, que está completa e em produção.

A API cobre: autenticação, fluxo de caixa (transações, parcelamento, orçamento),
carteira de investimentos (ativos, custodiantes, operações, posições, renda fixa),
múltiplas carteiras (potes de patrimônio), apuração completa de IR brasileiro,
metas financeiras e projeção patrimonial.

**Bloco 1 de remoções, primeiro grupo (20/08/2026):** rebalanceamento, Monte Carlo,
leitura por IA e auditoria saíram do produto — nas duas pontas. O front foi ajustado
ANTES da API, para que nenhuma tela ficasse chamando rota removida.

O front está construído e publicado na Vercel; consome a API de produção.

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
- Gráfico de projeção em SVG escrito à mão (`shared/components/series-chart`); a
  comparação com ngx-charts/ApexCharts está no docblock do componente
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
│   ├── projection/      # projeção patrimonial por juros compostos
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
- O gráfico de projeção exibe a premissa usada (a taxa de retorno informada) visível
  na tela, ao lado do resultado — nunca escondida atrás da curva.

## Regras de produto que a UI precisa respeitar

- **Não existe alerta de concentração, e a ausência é deliberada.** Ele era calculado
  contra uma meta de alocação, e o rebalanceamento saiu. Uma regra sem alvo ("classe
  acima de X% do patrimônio") é possível, mas escolher o X é decisão de produto ainda
  não tomada — a nota está em `blocks/attention-block.component.ts`.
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

Limitações da API que a UI hoje contorna. A correção adequada é no `aloca-api`.

Duas pendências que estavam aqui foram FECHADAS na API e saíram desta lista: o 500 em
meta de alocação duplicada (o módulo inteiro foi removido, e o `UniqueViolationFilter`
que nasceu dali continua traduzindo unique em 409 para o resto) e a ausência de
agregado mensal do fluxo de caixa — `GET /transactions/summary?month=` existe e o
dashboard consome.

- **A conta tem escrita parcial; falta excluir e falta encerrar sessões.**
  Conferido rota a rota em 18/08/2026, quando a superfície era só
  register/login/refresh/logout e `GET /users/me` — tudo o mais respondia 404.
  Reconferido na produção em 20/08/2026: dois endpoints passaram a existir
  nesse intervalo. Nenhum dos dois está no Swagger.

  **Existem hoje** (conferidos em 20/08/2026):

  - `PATCH /users/me` → 200. Aceita **`name` e `timezone`**, e só. Corpo vazio
    responde 400 `"Informe ao menos um campo para atualizar (name ou
    timezone)"`. Devolve o usuário inteiro.
  - `POST /auth/change-password` → 200. Recebe `currentPassword` e
    `newPassword` (8 a 72 caracteres) e devolve um **par novo de tokens** —
    quem consumir precisa trocar a sessão pelo par devolvido, não seguir com o
    antigo.

  ⚠️ **`baseCurrency` continua não editável** — `PATCH /users/me` com esse
  campo responde 400 `"property baseCurrency should not exist"`. Por isso o
  front pode seguir formatando todo valor em `pt-BR` com `BRL` fixo
  (`shared/format/decimal-format.ts`). **O alerta continua válido para o dia em
  que a API aceitar `baseCurrency`:** a formatação precisa passar a respeitá-la
  na mesma entrega — senão a tela exibe dólar com cifrão de real, e o erro não
  aparece em teste nenhum, porque tudo continua "funcionando".

  **Continuam 404** (conferidos em 20/08/2026): `PUT /users/me`,
  `DELETE /users/me`, `PATCH /auth/password`, `POST /auth/forgot-password`,
  `GET /auth/sessions` e `POST /auth/logout-all`.

  O que ainda é pendência de backend:

  1. **Excluir a conta** — nenhum endpoint (`DELETE /users/me`,
     `/users/me/delete`, `/auth/delete-account` e `/account`, todos 404). Com a
     remoção da auditoria caiu o impedimento de FK que a travava, mas continua
     faltando a decisão sobre o ledger — e o endpoint. Consequência prática:
     **conta de teste criada contra a produção não tem como ser apagada** —
     toda validação de ponta a ponta deixa um usuário órfão no banco.
  2. **Recuperar senha por e-mail** — `POST /auth/forgot-password` segue 404, e
     depende de infraestrutura de e-mail que o `aloca-api` declaradamente não
     tem (6f, fora de escopo). Deixou de bloquear a troca de senha, já que
     `change-password` existe; hoje só falta para quem esqueceu a senha.

  Fora dessa lista de propósito: encerrar todas as sessões. O `logout` revoga
  um refresh token e o access token segue válido até expirar — comportamento
  normal de JWT stateless, e a tela explica isso em vez de prometer o que não
  há.

  **A tela de Configurações consumir esses dois endpoints é feature nova, não
  conserto** — está prevista para o **Bloco 2 do plano de mudanças**. A tela
  hoje é só leitura, e isso deixou de ser contorno de limitação da API: é
  trabalho ainda não feito.

## Não fazer

- Não usar NgRx neste estágio (reavaliar só se o estado ficar genuinamente complexo).
- Não fazer nenhum cálculo financeiro no front — preço médio, IR e projeção são
  responsabilidade exclusiva da API. O front só exibe o que recebe.
- Não converter valores monetários para `number`.
- Não chamar nenhuma API externa diretamente (cotação, câmbio, LLM) — tudo passa
  pelo backend.
- Não commitar chaves ou segredos. A URL da API vai em `environment.ts` /
  `environment.prod.ts`, nunca hardcoded nos componentes.
