# Aloca — Web

Front-end da plataforma **Aloca**, gestão financeira pessoal brasileira para uso
individual. Une três coisas que normalmente moram em ferramentas separadas:

- **Fluxo de caixa** — receitas, despesas, parcelamento e orçamento por categoria.
- **Carteira de investimentos** — ações, BDRs, cripto e renda fixa, com custódia por
  corretora e preço médio correto.
- **Imposto de renda** — apuração mensal e anual pelas regras da Receita Federal,
  com DARF, isenção, prejuízo a compensar e exportação em CSV.

O diferencial não é agregar dado: é **calcular certo**. Preço médio, IR, projeção
patrimonial. O público é quem leva o próprio dinheiro a sério e quer ver o número
certo — não um app que promete enriquecimento.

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

| Peça         | Escolha                                     | Observação                                                                          |
| ------------ | ------------------------------------------- | ----------------------------------------------------------------------------------- |
| Framework    | Angular 22, **standalone components**       | nenhum `NgModule` no projeto                                                        |
| Estado       | **Angular Signals**                         | sem NgRx: projeto solo não paga o boilerplate                                       |
| Carregamento | lazy loading por feature                    | uma feature por chunk, via `loadChildren`                                           |
| HTTP         | `HttpClient` + interceptors funcionais      | auth com refresh rotacionado, e status global                                       |
| Gráficos     | **componente SVG próprio** (`series-chart`) | sem ngx-charts/ApexCharts: duas séries não pagam 300 kB de dependência              |
| Estilo       | SCSS + custom properties                    | tema em tempo de execução, zero cor literal fora de `_tokens.scss`                  |
| Tipografia   | Archivo variável, auto-hospedada            | 59,7 kB, subsetada e instanciada — ver [Design system](#design-system-e-identidade) |
| Testes       | Vitest + `@angular/core/testing`            | 150 passando; 4 de integração atrás de flag                                         |
| Formatação   | Prettier                                    | `npm run format` no fluxo normal                                                    |

| PWA | `@angular/service-worker` | instalável; casca em cache, resposta de API nunca |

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

| Arquivo                 | `apiUrl`                         | Quando                 |
| ----------------------- | -------------------------------- | ---------------------- |
| `environment.ts`        | `http://localhost:3000`          | `npm start`            |
| `environment.remote.ts` | `/api-remote` (proxy)            | `npm run start:remote` |
| `environment.prod.ts`   | `https://aloca-api.onrender.com` | build de produção      |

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
│   ├── auth/  dashboard/  cash-flow/  investments/  portfolio/
│   ├── fixed-income/  tax-report/  projection/  settings/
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
  (ativos, corretoras, categorias, tema, toasts).
- Estado de tela composta: um _store_ provido pela própria rota
  (`DashboardStore`), que morre junto com a tela — voltar ao dashboard recarrega em
  vez de mostrar número velho.
- Estado que precisa sobreviver a F5 e a link compartilhado vai para a **URL**:
  mês dos lançamentos e do Fiscal, filtros do ledger de operações (`assetId`,
  `custodianId`, `type`) e o recorte por categoria dos lançamentos. No Fiscal, a
  PRESENÇA de `year` é o que diz que o recorte é anual — `month` fica na URL nos
  dois modos, então alternar mês → ano → mês devolve o mesmo mês.

---

## As telas

Quatro destinos no menu, mais Ajustes na engrenagem do cabeçalho. A lista é a
arquitetura de informação do produto: Início responde _quanto eu tenho_,
Lançamentos _o que entra e sai_, Investimentos _onde o dinheiro está_, Fiscal
_quanto eu devo_.

As rotas são em português porque a URL é superfície do produto. Toda rota antiga
redireciona para a sucessora, e o que não tem sucessora cai na Início. Todas as
áreas carregam sob demanda.

### Início — `/inicio`

A única tela que cruza módulos. A ordem dos blocos é a tese dela:

1. **Patrimônio a custo**, com a composição por classe numa faixa proporcional. A
   base é mista e a tela diz isso: posição entra pelo **custo** (o que foi pago,
   não cotação), renda fixa entra pelo valor de hoje com os juros contratados.
2. **Este mês** — receitas, despesas e saldo, todos agregados pela API
   (`GET /transactions/summary`). O total é pendente + pago; cancelado fica fora, e
   a tela explica isso em vez de deixar o número inexplicado.
3. **Precisa da sua atenção** — DARF a pagar, orçamento estourado e lançamentos
   pendentes. Cada item leva à tela que resolve.

Os números vêm de `GET /dashboard/summary`, uma resposta só, sem LLM e sem token
gasto. Havia um bloco de leitura interpretativa por IA, que saiu no primeiro grupo
do Bloco 1 de remoções junto com o módulo `ai-insights` da API, e um de metas, que
saiu no segundo.

### Lançamentos — `/lancamentos`

Duas abas, que compartilham o mês da query string: trocar de aba não perde o
período, porque é o mesmo recorte visto de dois ângulos.

- **Lançamentos** — do mês de competência, com parcelamento. Uma compra parcelada
  é lançada uma vez e a API a desmembra: cada mês mostra só a parcela dele, e o
  chip `3/12` abre a série inteira. Todo lançamento pertence a uma **conta**, e a
  lista recorta por ela. As ações dependem do estado: paga não edita, não cancela
  e não exclui — mas **desfaz o pagamento**, que a devolve à faixa editável.
- **Transferência entre contas**, a partir da mesma tela. Não é receita nem
  despesa: é o mesmo dinheiro mudando de lugar, fica fora do gasto do mês e do
  relatório por categoria.
- **Orçamento** — limite mensal por categoria de despesa, com o consumo já
  calculado pela API (inclui pendente). Cada linha leva aos lançamentos daquela
  categoria no mês.

### Investimentos — `/investimentos`

Duas abas e um bloco. Por baixo continuam sendo dois módulos com modelos
diferentes — quantidade e preço médio de um lado, valor aplicado e taxa contratada
do outro —, e é assim que tem de ser: juntar os modelos quebraria preço médio e
apuração de IR. O que se unificou é a leitura.

- **Variável** — posições: quantidade, preço médio e custo total por par ativo +
  corretora. O ticker leva ao ledger daquele ativo
  (`/investimentos/operacoes`), que também tem atalho na barra da aba. O ledger
  cobre compra, venda, desdobramento, grupamento, bonificação, dividendo e JCP,
  com filtros na URL, então o recorte é linkável.
- **Renda fixa** — aplicações ativas com o valor de hoje calculado linha a linha,
  simulação de resgate (IOF dos primeiros 30 dias, IR pela tabela regressiva,
  valor líquido) e o resgate. Aplicação resgatada continua listada com os valores
  que a API persistiu — nada é recalculado depois.
- **Evolução do patrimônio** (bloco) — série mensal por classe, a partir dos
  snapshots que a API grava. O rótulo vem com o dado e diz o que ele responde:
  a custo, o gráfico mostra **quanto foi aportado ao longo do tempo**, não
  quanto rendeu — rendimento exigiria preço de mercado, que o sistema não tem.
  Quando uma operação retroativa deixa os meses seguintes obsoletos, o aviso
  aparece com o botão que reconstrói a série.
- **Projeção** (bloco, abaixo das abas) — juros compostos sobre o patrimônio
  atual, com aporte mensal. Fica fora das abas porque projeta o patrimônio
  inteiro. A premissa — a taxa de retorno — é **visível na tela**, porque é input
  do usuário: o sistema não estima retorno, e o aviso de "simulação, não previsão"
  acompanha o bloco.

`/investimentos/novo` é a porta única: pergunta em português o que aconteceu e
encaminha para o cadastro certo.

`/investimentos/importar` traz o histórico do **relatório de negociação da
B3**, em três etapas. A do meio é a que importa: antes de gravar qualquer
coisa, a tela mostra a **posição resultante** — quantidade e preço médio por
ativo — para comparar com o extrato da corretora. Divergência ali costuma ser
evento corporativo faltando, que o arquivo da B3 não lista. As taxas entram
pelo total da nota de corretagem e são rateadas proporcionalmente ao valor
financeiro; o número que aparece por negócio é rateio, não o valor real dele.
Um lote inteiro pode ser desfeito depois.

### Fiscal — `/fiscal`

Uma tela. O alternador **Mês | Ano** troca o recorte sem trocar de lugar, e o
seletor muda de forma com ele.

- **Mês** — apuração por modalidade (swing, day trade, cripto), isenção, prejuízo
  compensado e a compensar, resgates de renda fixa e a data-limite do DARF. Swing
  e day trade nunca se somam; o IOF nunca entra em total de IR.
- **Ano** — totais por classe fiscal e os doze meses navegáveis; clicar num mês
  volta ao recorte mensal, na mesma tela.

O botão de exportar diz o ano (**"Exportar 2026"**) porque a API só gera CSV
anual — um rótulo genérico prometeria o arquivo do mês que está na tela.

Aviso permanente: **é estimativa para conferência**, não substitui a apuração
oficial.

### Ajustes — `/ajustes`

Engrenagem no canto do cabeçalho, fora do menu: ninguém abre o app para gerenciar
corretora, e o caminho normal de criação é inline, dentro dos formulários.

- **Perfil** — dados da conta, sessão e diagnóstico da API (com teste que distingue
  "caiu" de "está acordando"). Somente leitura — ver
  [Estado atual](#estado-atual-e-limitações).
- **Contas** — onde o dinheiro está: corrente, poupança, espécie. Cada linha mostra
  o saldo **aberto nas parcelas que o formam** (inicial, entradas, saídas,
  transferências recebidas e enviadas) e leva aos lançamentos daquela conta. O
  saldo inicial trava no primeiro lançamento; conta com histórico não se exclui,
  arquiva-se; conta com saldo não se arquiva antes de esvaziar.
- **Categorias** — receita e despesa; o tipo é imutável depois de criada.
- **Corretoras** e **Ativos** — cadastros de apoio. Ticker e classe do ativo são
  imutáveis depois de criados.

---

## Regras de produto que a interface respeita

Não são detalhes de UI: mudar qualquer uma altera o que a pessoa entende do próprio
dinheiro.

- **Não há alerta de concentração.** Ele dependia de metas de alocação, e o
  rebalanceamento foi removido; refazê-lo sem alvo exige escolher um limite, que é
  decisão de produto ainda não tomada.
- **Aportar não é gastar.** Ao registrar uma compra você pode informar a conta de
  onde saiu o dinheiro; o movimento entra como transferência entre o seu caixa e o
  seu investimento, nunca como despesa. Se entrasse como despesa, o gasto por
  categoria ficaria inutilizável em qualquer mês com aporte.
- **O desembolso inclui taxas; a base de custo não.** Os dois números diferem de
  propósito, e a tela avisa onde a conta é escolhida.
- **Saldo inicial não se reescreve.** É o único valor de caixa que o sistema não
  deriva; depois do primeiro lançamento a correção é um lançamento de ajuste, não
  uma reescrita do ponto de partida.
- **Onde o papel está guardado é fato, e a corretora é o único eixo.** Não há
  camada organizacional por cima dela: os potes de patrimônio (carteiras) saíram
  no segundo grupo do Bloco 1, e com eles a única abstração que competia com a
  corretora pelo mesmo nome.
- **Relatório fiscal é apoio, não declaração.**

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

### A marca

Uma **pilha de alocação**: três faixas de larguras proporcionais, da mais larga na
base à mais estreita no topo. Lê-se como distribuição de patrimônio, como o vértice
de um _A_, e como a operação que o produto faz em todos os módulos — dividir um todo
em partes na proporção certa. O documento de identidade completo está em
`docs/aloca-marca.html`.

**Marca e semântica são paletas separadas.** Marinho e âmbar identificam o produto;
verde e vermelho nunca decoram nada, só aparecem quando um número é positivo ou
negativo. Se a marca fosse verde, todo número positivo pareceria cromo da interface.

Três consequências práticas, todas medidas:

- **O âmbar não vai ao botão principal.** No tema escuro ele está a ΔE76 **10.7** do
  laranja da classe cripto, com o piso da paleta categórica em 25.6 — cromo e dado
  na mesma cor. Ele fica na faixa do topo do símbolo e na barra do item ativo do
  menu, só. O primário segue o azul de carimbo.
- **A marca é inline, nunca `<img>`.** Dentro de `<img>` o SVG é documento isolado:
  as variáveis do tema não atravessam e a palavra cai no marinho — **1.33:1** contra
  a página escura, invisível. Um componente serve o cabeçalho e a tela de entrada.
- **A palavra do lockup é Georgia, por decisão.** O desenho pedia Instrument Serif,
  que nunca esteve embarcada; na prática já renderizava em Georgia. Decisão
  explícita em vez de dependência escondida.

### Identidade

O vocabulário visual vem do papel impresso do assunto — nota de corretagem, DARF,
livro razão —, não de dashboard genérico.

**Uma família tipográfica, três vozes**, pelo eixo de largura da Archivo variável:

| Voz       | Largura | Onde                                                         |
| --------- | ------- | ------------------------------------------------------------ |
| carimbo   | 80%     | cabeçalho de coluna, selo, o rótulo que diz a base do número |
| interface | 100%    | texto, títulos, botões                                       |
| número    | 112%    | valor apurado — e a marca, que fala a mesma língua           |

A fonte é auto-hospedada, instanciada em `wght 400–700` / `wdth 78–115` e subsetada
para o que o app escreve: **59,7 kB** contra 90 kB do arquivo cheio. Com `preload`,
`font-display: swap` e a pilha de sistema como fallback.

**A assinatura é o fio duplo.** No livro razão e no resumo da nota de corretagem, o
valor que _fecha_ um bloco leva fio duplo. É o único ornamento do app e significa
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

| Campo            | Valor                                                             |
| ---------------- | ----------------------------------------------------------------- |
| Build command    | `npm run build`                                                   |
| Output directory | **`dist/aloca-web/browser`**                                      |
| Framework preset | nenhum (`null`)                                                   |
| Node             | 24.x, o default da Vercel — o `engines` do projeto aceita 22 e 24 |

O `outputDirectory` tem o `/browser` no fim porque é assim que o builder
`@angular/build:application` separa o bundle do navegador de um eventual bundle de
servidor. Apontar para `dist/aloca-web` publica um diretório que só contém a pasta
`browser`, e o site responde 404 em tudo.

**O rewrite de SPA é obrigatório.** Sem ele, recarregar `/investimentos/operacoes`
ou abrir `/fiscal` por link devolve 404: esses caminhos não existem como arquivo,
quem resolve é o router no cliente. O `vercel.json` manda todo caminho não-arquivo
para o `index.html` — e como a Vercel aplica _rewrites_ só depois de tentar o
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

As áreas do produto estão implementadas, com design system, temas claro e escuro,
responsividade, acessibilidade e identidade visual aplicados.

**Bloco 1 de remoções (20/08/2026).** O front saiu antes da API em cada grupo, para
que nenhuma tela ficasse chamando endpoint que deixaria de existir.

1. Rebalanceamento, Monte Carlo e o bloco de leitura por IA do dashboard.
2. Carteiras (potes de patrimônio) e metas financeiras.
3. Arquitetura de informação: nove itens de menu em cinco grupos viraram quatro
   destinos, mais Ajustes no cabeçalho. Renda fixa virou aba de Investimentos, a
   projeção virou bloco, o Fiscal virou uma tela só e os cadastros de apoio saíram
   da navegação.

Rota removida sem sucessora cai no catch-all e volta para o Início; rota que só
mudou de lugar redireciona para a sucessora, preservando a query string. Nenhuma
URL órfã fica acessível.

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
