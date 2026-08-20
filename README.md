# Aloca — Web

Front-end da plataforma **Aloca**, gestão financeira pessoal brasileira para uso
individual. Une três coisas que normalmente moram em ferramentas separadas:

- **Fluxo de caixa** — receitas, despesas, parcelamento e orçamento por categoria.
- **Carteira de investimentos** — ações, BDRs, cripto e renda fixa, com custódia por
  corretora e preço médio correto.
- **Imposto de renda** — apuração mensal e anual pelas regras da Receita Federal,
  com DARF, isenção, prejuízo a compensar e exportação em CSV.

O diferencial não é agregar dado: é **calcular certo**. Preço médio, IR, onde
aportar para chegar na alocação-alvo. O público é quem leva o próprio dinheiro a
sério e quer ver o número certo — não um app que promete enriquecimento.

Este repositório é só a interface. Todo cálculo vive na API
([`aloca-api`](https://github.com/lbarcelarc/aloca-api)) — ver
[Formatação e cálculo](#formatação-e-cálculo-a-regra-que-organiza-o-projeto).

---

## Sumário

- [Stack](#stack)
- [Como rodar](#como-rodar)
- [Arquitetura](#arquitetura)
- [As telas](#as-telas)
- [Regras de produto que a interface respeita](#regras-de-produto-que-a-interface-respeita)
- [Formatação e cálculo](#formatação-e-cálculo-a-regra-que-organiza-o-projeto)
- [Design system e identidade](#design-system-e-identidade)
- [Acessibilidade](#acessibilidade)
- [Testes](#testes)
- [Deploy](#deploy)
- [Estado atual e limitações](#estado-atual-e-limitações)
- [Convenções para quem for mexer](#convenções-para-quem-for-mexer)

---

## Stack

| Peça | Escolha | Observação |
| --- | --- | --- |
| Framework | Angular 22, **standalone components** | nenhum `NgModule` no projeto |
| Estado | **Angular Signals** | sem NgRx: projeto solo não paga o boilerplate |
| Carregamento | lazy loading por feature | uma feature por chunk, via `loadChildren` |
| HTTP | `HttpClient` + interceptors funcionais | auth com refresh rotacionado, e status global |
| Gráficos | **componente SVG próprio** (`series-chart`) | sem ngx-charts/ApexCharts: duas séries e uma faixa não pagam 300 kB de dependência |
| Estilo | SCSS + custom properties | tema em tempo de execução, zero cor literal fora de `_tokens.scss` |
| Tipografia | Archivo variável, auto-hospedada | 59,7 kB, subsetada e instanciada — ver [Design system](#design-system-e-identidade) |
| Testes | Vitest + `@angular/core/testing` | 191 passando; 4 de integração atrás de flag |
| Formatação | Prettier | `npm run format` no fluxo normal |

Dependências de runtime: `@angular/*`, `rxjs`, `tslib`. Só.

---

## Como rodar

### Pré-requisitos

- Node **22** ou **24** (`engines` do `package.json`)
- A API rodando — local, ou a de produção via proxy (abaixo)

### Contra a API local

```bash
npm ci
npm start           # http://localhost:4200 → http://localhost:3000
```

### Contra a API de produção

```bash
npm run start:remote
```

A API de produção **não** devolve cabeçalho de CORS para `http://localhost:4200`,
então o navegador não pode falar direto com ela. Neste modo as chamadas saem para
o caminho relativo `/api-remote` e o dev-server faz o proxy (`proxy.conf.json`),
onde CORS não se aplica por ser servidor-a-servidor.

### Build

```bash
npm run build       # dist/aloca-web
npm test            # suíte completa
```

### Ambientes

| Arquivo | `apiUrl` | Quando |
| --- | --- | --- |
| `environment.ts` | `http://localhost:3000` | `npm start` |
| `environment.remote.ts` | `/api-remote` (proxy) | `npm run start:remote` |
| `environment.prod.ts` | `https://aloca-api.onrender.com` | build de produção |

**Nenhuma URL de API pode ser escrita em componente ou serviço** — sempre por aqui.

### Cold start

A API roda no free tier do Render e hiberna depois de ~15 minutos parada. A
primeira requisição da sessão pode levar **50 segundos ou mais**. A interface
trata isso explicitamente: nenhum spinner desiste no meio, e o
`cold-start-notice` explica a demora em vez de deixar a tela parecer travada.

---

## Arquitetura

```
src/app/
├── core/               # guard de rota, interceptors, serviços singleton
│   ├── guards/         # authGuard, guestGuard
│   ├── interceptors/   # auth (token + refresh), request-status
│   ├── models/         # contratos da API, um arquivo por domínio
│   └── services/       # HTTP por recurso + tema, toast, storage de token
├── shared/             # design system: componentes, diretivas, pipes, formato
│   ├── components/     # card, modal, empty-state, skeleton, toast, seletor de
│   │                   # mês, signed-value, gráfico de série, casca
│   ├── directives/     # appButton, appBadge, appDataTable
│   ├── format/         # decimal, mês, entrada decimal
│   └── styles/         # _tokens.scss, _base.scss, breakpoints
├── features/           # uma pasta por área, todas lazy
│   ├── auth/  dashboard/  cash-flow/  portfolio/  fixed-income/
│   ├── wallets/  goals/  tax-report/  rebalance/  projection/  settings/
├── state/              # signals compartilhados entre features
└── app.routes.ts       # lazy loading por feature
```

### Autenticação

Par de tokens JWT: access de curta duração e **refresh rotacionado de uso único**.

O `authInterceptor` injeta o `Authorization` e, no 401, renova a sessão. Dois
detalhes que não são acidentais:

- **A renovação é um único observable compartilhado** no `AuthService`. N
  requisições que tomem 401 ao mesmo tempo se inscrevem no mesmo stream, então sai
  **um** `POST /auth/refresh`. Como o refresh token da API é de uso único, disparar
  dois significaria queimar o segundo.
- **A retentativa é única.** A requisição refeita fica fora do `catchError`, então
  um segundo 401 propaga e derruba a sessão em vez de realimentar o ciclo.

### Estado

- Estado local de tela: `signal()` no componente.
- Estado compartilhado entre telas: serviço com `signal` privado + `asReadonly()`
  (ativos, corretoras, carteiras, categorias, tema, toasts).
- Estado de tela composta: um *store* provido pela própria rota
  (`DashboardStore`), que morre junto com a tela — voltar ao dashboard recarrega em
  vez de mostrar número velho.
- Estado que precisa sobreviver a F5 e a link compartilhado vai para a **URL**:
  mês do fluxo de caixa e do IR, ano do IR anual, filtros do ledger de operações
  (`assetId`, `custodianId`, `type`) e o recorte por categoria das transações.

---

## As telas

Dez áreas, todas com carregamento sob demanda.

### Visão geral — `/dashboard`

A única tela que cruza módulos. A ordem dos blocos é a tese dela:

1. **Patrimônio a custo**, com a composição por classe numa faixa proporcional. A
   base é mista e a tela diz isso: posição entra pelo **custo** (o que foi pago,
   não cotação), renda fixa entra pelo valor de hoje com os juros contratados.
2. **Este mês** — receitas, despesas e saldo, todos agregados pela API
   (`GET /transactions/summary`). O total é pendente + pago; cancelado fica fora, e
   a tela explica isso em vez de deixar o número inexplicado.
3. **Precisa da sua atenção** — DARF a pagar, orçamento estourado, concentração
   acima do alvo e lançamentos pendentes. Cada item leva à tela que resolve.
4. **Metas** em andamento.
5. **Leitura do seu momento** — texto interpretativo gerado por LLM, **sob
   demanda**: abrir o dashboard traz os números; o texto só sai no clique. O aviso
   de que aquilo reescreve o que já está na tela, não consulta mercado e não é
   recomendação fica visível antes e depois de gerar.

### Fluxo de caixa — `/cash-flow`

- **Transações** — lançamentos do mês de competência, com parcelamento. Uma compra
  parcelada é lançada uma vez e a API a desmembra: cada mês mostra só a parcela
  dele, e o chip `3/12` abre a série inteira. As ações oferecidas dependem do
  estado: paga não edita, não cancela e não exclui.
- **Orçamento** — limite mensal por categoria de despesa, com o consumo já
  calculado pela API (inclui pendente). Cada linha leva aos lançamentos daquela
  categoria no mês.
- **Categorias** — receita e despesa; o tipo é imutável depois de criada.

### Ativos e operações — `/portfolio`

- **Posições** — quantidade, preço médio e custo total por par ativo + corretora.
  O ticker leva ao ledger daquele ativo.
- **Operações** — o ledger: compra, venda, desdobramento, grupamento, bonificação,
  dividendo e JCP. Filtros vivem na URL, então o recorte é linkável.
- **Ativos** e **Corretoras** — cadastros de apoio. Ticker e classe do ativo são
  imutáveis depois de criados.

### Renda fixa — `/fixed-income`

Aplicações ativas com o valor de hoje calculado linha a linha, simulação de resgate
(IOF dos primeiros 30 dias, IR pela tabela regressiva, valor líquido) e o resgate
propriamente dito. Aplicação resgatada continua listada, com os valores que a API
persistiu no momento do resgate — nada é recalculado depois.

### Carteiras — `/wallets`

Carteira separa patrimônio por **intenção** (reserva, aposentadoria). Não é onde o
dinheiro está: quem guarda o papel é a corretora. Uma carteira reúne posições de
várias corretoras; transferir uma posição entre carteiras é troca de rótulo.

### Metas — `/goals`

A meta lê o valor acumulado de uma fonte — patrimônio total, classe de ativo,
corretora, carteira, ou valor manual — em vez de exigir lançamento de aporte. Tem
progresso, prazo, aporte mensal necessário, e pode ser cancelada (arquivada) e
reaberta.

### Rebalanceamento — `/rebalance`

- **Simular aporte** — dado um valor, a API responde onde comprar para aproximar a
  alocação dos alvos. **Nunca sugere venda.**
- **Alvos de alocação** — por classe ou por ativo específico, com a precedência
  explicada na tela: alvo de ativo recorta o ativo do balde da classe.

### Projeção — `/projection`

Juros compostos e Monte Carlo (percentis 10/50/90). As premissas — retorno,
volatilidade, número de cenários — ficam **visíveis na tela**, porque são input do
usuário: o sistema não estima retorno nem mede volatilidade de carteira.

### IR — `/tax-report`

- **Mensal** — apuração por modalidade (swing, day trade, cripto), isenção,
  prejuízo compensado e a compensar, resgates de renda fixa e a data-limite do
  DARF. Swing e day trade nunca se somam; o IOF nunca entra em total de IR.
- **Anual** — totais por classe fiscal, mês a mês navegável e exportação em CSV.

Em toda a área existe um aviso permanente: **é estimativa para conferência**, não
substitui a apuração oficial.

### Configurações — `/settings`

Perfil, sessão e diagnóstico da API (com teste de disponibilidade que distingue
"caiu" de "está acordando"). Hoje é somente leitura — ver
[Estado atual](#estado-atual-e-limitações).

---

## Regras de produto que a interface respeita

Não são detalhes de UI: mudar qualquer uma altera o que a pessoa entende do próprio
dinheiro.

- **O rebalanceamento nunca sugere venda.** Alerta de concentração é informativo, e
  o texto diz isso.
- **Carteira é organizacional; corretora é fato.** Transferir posição entre
  carteiras não gera imposto nem movimenta dinheiro, e a interface não sugere que
  gere.
- **Uma posição (ativo + corretora) pertence a uma carteira só.** Não existe tela
  para dividir a mesma posição entre carteiras — a API recusaria.
- **Meta atingida não regride.** Se o patrimônio cair depois, a meta continua
  atingida, com o valor congelado do momento em que foi batida.
- **Relatório fiscal é apoio, não declaração.**
- **O texto da IA não traz informação nova.** Ele reescreve números que já estão na
  tela — e os números exibidos vêm da mesma resposta que gerou o texto, senão a
  frase deixaria de ser verdade.

---

## Formatação e cálculo: a regra que organiza o projeto

**O front apresenta. Nunca calcula.**

A API devolve todo valor monetário como **string com escala fixa** (dinheiro com 2
casas, quantidade com 8, taxa com 4). Isso foi padronizado no backend justamente
para o front não precisar adivinhar.

- Nunca `parseFloat` para exibir: a string já está certa, e converter para `number`
  introduz erro de ponto flutuante.
- Nunca somar, subtrair ou derivar valor monetário aqui. Quando o dashboard
  precisou de saldo do mês, a resposta não foi somar no cliente — foi esperar o
  `GET /transactions/summary` existir na API.
- Formatação de exibição em `shared/format/decimal-format.ts`, com
  `Intl.NumberFormat` em `pt-BR`/`BRL`.

A única "conta" que o front faz é largura de barra de progresso e classificação de
sinal por leitura do primeiro caractere da string — nenhuma das duas produz número
que alguém vá declarar.

---

## Design system e identidade

### Fundação

Tokens em `shared/styles/_tokens.scss`, sempre custom properties — nunca variável
SCSS, porque `$cor` é resolvida na compilação e não muda quando o usuário troca de
tema. O tema escuro **não duplica regra**: redefine o valor dos mesmos tokens.

Componentes base: cartão, campo, botão (diretiva), selo (diretiva), tabela
responsiva (diretiva), modal com foco preso, estado vazio, skeleton, toast,
seletor de mês e `signed-value`.

### Identidade

O vocabulário visual vem do papel impresso do assunto — nota de corretagem, DARF,
livro razão —, não de dashboard genérico.

**Uma família tipográfica, três vozes**, pelo eixo de largura da Archivo variável:

| Voz | Largura | Onde |
| --- | --- | --- |
| carimbo | 80% | cabeçalho de coluna, selo, o rótulo que diz a base do número |
| interface | 100% | texto, títulos, botões |
| número | 112% | valor apurado — e a marca, que fala a mesma língua |

A fonte é auto-hospedada, instanciada em `wght 400–700` / `wdth 78–115` e subsetada
para o que o app escreve: **59,7 kB** contra 90 kB do arquivo cheio. Com `preload`,
`font-display: swap` e a pilha de sistema como fallback.

**A assinatura é o fio duplo.** No livro razão e no resumo da nota de corretagem, o
valor que *fecha* um bloco leva fio duplo. É o único ornamento do app e significa
"daqui não passa: este é o valor apurado". Ele tem a largura do número, nunca a do
cartão, e só aparece onde algo fecha: patrimônio, saldo do mês, imposto devido,
total da carteira, líquido do resgate, patrimônio ao fim da projeção.

Duas regras que a largura variável impõe:

- **Uma largura por coluna.** A voz expandida é para número solto; dentro de uma
  coluna todas as células usam a mesma largura, senão o alinhamento que
  `tabular-nums` garante se perde.
- **Ornamento que atrapalhe leitura de número é defeito, não estilo.**

### Cor

Paleta de intenção (primário, positivo, negativo, atenção) e paleta **categórica**
das classes de ativo. A categórica não é semântica: laranja em cripto não significa
alerta. Os quatro tons mantêm distância perceptual medida em ΔE76 — o par mais
próximo (ação × BDR) está em 35,2 no claro e 25,6 no escuro.

Todos os pares de texto/fundo passam em **WCAG AA** nos dois temas, e a conta é
refeita antes de qualquer cor nova entrar. Os valores medidos estão comentados no
próprio `_tokens.scss`.

### Responsivo

Tabela densa vira lista de cartões por **container query**, não por largura de
janela: numa janela de 900px a lateral fixa consome 15rem e sobram ~600px para uma
tabela de seis colunas — a janela ainda mede 900, mas a tabela não cabe. Quem
decide é o espaço do cartão.

---

## Acessibilidade

- **Positivo e negativo nunca dependem só de cor.** O `signed-value` imprime o
  sinal (+/−) e a palavra ("lucro"/"prejuízo", "receita"/"despesa",
  "sobrando"/"faltando"). A cor é reforço — funciona em daltonismo e impresso em
  preto e branco.
- Contraste AA nos dois temas, medido.
- `prefers-reduced-motion` respeitado globalmente.
- Foco visível em tudo que recebe foco; modal e seletor de mês prendem o foco e o
  devolvem ao elemento que os abriu.
- Seletor de mês navegável só pelo teclado (setas, PageUp/PageDown, Home/End, Esc).
- Documento em `lang="pt-BR"`.

---

## Testes

```bash
npm test                 # 191 passando + 4 pulados
ALOCA_E2E=1 npm test     # inclui os 4, contra a API de verdade
```

Vitest com jsdom. A suíte cobre o que quebraria em silêncio: contratos de
componente, o interceptor de refresh, utilitários de formato, e — o mais
importante — **regras travadas pelo negativo**:

- nenhum `<button>` nos alertas de concentração do rebalanceamento (a tela não pode
  oferecer venda);
- ausência do total proibido no IR (swing + day trade nunca somam);
- zero `<input>` na tela de configurações enquanto ela for somente leitura;
- o cancelado não entra no total do mês.

Os 4 pulados são de **integração contra a API de produção**
(`core/auth.e2e.spec.ts`): eles criam um usuário de verdade, exercitam o ciclo de
refresh rotacionado e provam que N requisições simultâneas com 401 gastam **um só**
refresh token. Ficam atrás de `ALOCA_E2E=1` porque dependem de rede e do cold start
do Render — o timeout deles é de 120 segundos, por isso.

Regra do projeto: se um teste quebrar por mudança de marcação, ajuste **preservando
exatamente o que ele verifica** — e diga quais e por quê.

---

## Deploy

Vercel, site estático. A configuração está versionada em **`vercel.json`** — nada
depende de campo digitado no painel:

| Campo | Valor |
| --- | --- |
| Build command | `npm run build` |
| Output directory | **`dist/aloca-web/browser`** |
| Framework preset | nenhum (`null`) |
| Node | 24.x, o default da Vercel — o `engines` do projeto aceita 22 e 24 |

O `outputDirectory` tem o `/browser` no fim porque é assim que o builder
`@angular/build:application` separa o bundle do navegador de um eventual bundle de
servidor. Apontar para `dist/aloca-web` publica um diretório que só contém a pasta
`browser`, e o site responde 404 em tudo.

**O rewrite de SPA é obrigatório.** Sem ele, recarregar `/portfolio/operations` ou
abrir `/wallets/:id` por link devolve 404: esses caminhos não existem como arquivo,
quem resolve é o router no cliente. O `vercel.json` manda todo caminho não-arquivo
para o `index.html` — e como a Vercel aplica *rewrites* só depois de tentar o
sistema de arquivos, os assets (JS, CSS, fonte, favicon) continuam sendo servidos
normalmente.

**O domínio publicado precisa constar no `CORS_ORIGIN` da API**, que é variável do
Render (não do Vercel). Sem isso o front sobe, carrega, e quebra em toda chamada —
com erro de CORS no console e nada na tela. Vale para o domínio de produção e para
qualquer domínio de preview que se queira usar contra a API real.

A fonte vai como asset em `public/fonts/`, servida pelo mesmo domínio — nenhum CDN
externo em runtime. Ela recebe cache de 7 dias no `vercel.json`; não é `immutable`
porque o nome do arquivo não é versionado por hash, e um cache eterno esconderia a
troca da fonte. O resto do bundle é hasheado pelo próprio build (`outputHashing`),
então a Vercel pode cachear à vontade.

---

## Estado atual e limitações

As dez áreas estão implementadas, com design system, temas claro e escuro,
responsividade, acessibilidade e identidade visual aplicados.

**O que a API já oferece e esta interface ainda não usa** (a tela de configurações
foi escrita quando esses endpoints não existiam):

- `PATCH /users/me` — editar nome e fuso horário. A tela ainda diz que não é
  possível editar.
- `POST /auth/change-password` — trocar a senha estando logado, com revogação das
  demais sessões. A tela ainda diz que não existe caminho para isso.

`baseCurrency` continua **fora** do que a API deixa editar, de propósito: não é
campo de formatação, é a moeda em que o ledger inteiro está denominado. Enquanto
for assim, o `BRL` fixo na formatação do front está correto.

**Fora de escopo por ora:** excluir a conta (envolve decidir o destino do ledger e
do log de auditoria), encerrar todas as sessões a partir da interface, e
recuperação de senha por e-mail — que depende de infraestrutura de e-mail que a API
declaradamente não tem.

**Sem cotação de mercado.** Nenhuma tela mostra valor de mercado de ação ou cripto,
porque a API ainda não busca cotação. Onde aparece "patrimônio", a base é custo — e
toda tela que mostra esse número explica isso.

---

## Convenções para quem for mexer

**Faça:**

- Componente standalone, sem `NgModule`; feature nova entra por lazy loading.
- `signal()` para estado; `computed()` para derivação; `effect()` só quando algo
  externo precisa reagir.
- Toda chamada HTTP passa pelos interceptors de `core/`.
- Erro de validação da API (por campo, do class-validator) aparece **no campo**,
  não como mensagem genérica.
- Valor monetário sempre por `var(--token)` de estilo e pelo pipe de formatação.
- Tabela densa dentro de `app-card` com `appDataTable` — é o que garante o colapso
  em cartões.
- Estado que faça sentido compartilhar ou recarregar vai para a query string.

**Não faça:**

- Não calcule dinheiro: nem soma, nem média, nem imposto, nem projeção.
- Não converta valor monetário para `number`.
- Não sinalize positivo/negativo só por cor.
- Não use largura de janela para decidir colapso de tabela.
- Não escreva cor literal fora de `_tokens.scss`.
- Não chame API externa direto do front (cotação, câmbio, LLM) — tudo pelo backend.
- Não commite chave nem URL de API em componente; use `environment.ts`.
- Não afrouxe asserção de teste para fazer marcação nova passar.
