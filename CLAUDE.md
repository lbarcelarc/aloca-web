# Aloca Web

## Contexto

Frontend Angular da plataforma Aloca — gestão financeira pessoal. Consome a API do
repositório `aloca-api`, que está completa e em produção.

A API cobre: autenticação, fluxo de caixa (transações, parcelamento, orçamento),
carteira de investimentos (ativos, custodiantes, operações, posições, renda fixa),
apuração completa de IR brasileiro e projeção patrimonial.

**Bloco 1 de remoções (20/08/2026), nas duas pontas.** O front sai ANTES da API em
cada grupo, para que nenhuma tela fique chamando rota removida.

- **Primeiro grupo:** rebalanceamento, Monte Carlo, leitura por IA e auditoria.
- **Segundo grupo:** carteiras (potes de patrimônio) e metas financeiras. As duas
  andavam juntas — `Goal.sourceWalletId` existia porque meta contra patrimônio
  total conta o mesmo dinheiro duas vezes, então manter metas sem carteiras
  devolveria o problema de earmarking que as carteiras resolviam.

O front está construído e publicado na Vercel; consome a API de produção.

## Não fazer

- Não usar NgRx neste estágio (reavaliar só se o estado ficar genuinamente complexo).
- Não fazer nenhum cálculo financeiro no front — preço médio, IR e projeção são
  responsabilidade exclusiva da API. O front só exibe o que recebe.
- Não converter valores monetários para `number`.
- Não chamar nenhuma API externa diretamente (cotação, câmbio, LLM) — tudo passa
  pelo backend.
- Não commitar chaves ou segredos. A URL da API vai em `environment.ts` /
  `environment.prod.ts`, nunca hardcoded nos componentes.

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

## Arquitetura de informação

Quatro destinos no menu, mais Ajustes na engrenagem do cabeçalho. Esta é a
estrutura do produto, não um detalhe de layout — mexer nela é mexer no que o
app diz que faz.

| Destino       | Rota             | Conteúdo                                                                                                                 |
| ------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Início        | `/inicio`        | Saldo em conta (tese), mês corrente, o que pede ação — **caixa, não patrimônio**                                         |
| Lançamentos   | `/lancamentos`   | Abas: Lançamentos, Recorrentes e Orçamento; transferência entre contas; recorte por conta                                |
| Investimentos | `/investimentos` | **Patrimônio total (tese, acima das abas)**; abas Variável e Renda fixa; blocos de evolução e projeção; importação da B3 |
| Fiscal        | `/fiscal`        | Uma tela: alternador Mês/Ano, resultado, exportar                                                                        |
| Ajustes       | `/ajustes`       | Perfil, **Contas**, Categorias, Corretoras, Ativos                                                                       |

Sub-rotas: `/lancamentos/recorrentes`, `/lancamentos/orcamento`, `/investimentos/renda-fixa`,
`/investimentos/operacoes` (+ `/nova`), `/investimentos/novo` (porta única),
`/investimentos/importar` (importação da B3),
`/ajustes/{contas,categorias,corretoras,ativos}`.

Três decisões que a lista não explica:

- **Operações não é aba.** É o ledger por trás de uma posição, alcançado pelo
  ticker; vira aba e passa a parecer um terceiro tipo de investimento.
- **A projeção é bloco, fora das abas**, porque projeta o patrimônio inteiro.
  Dentro de uma aba, diria que é sobre metade do dinheiro.
- **Mês e ano do Fiscal são o mesmo recorte**, então são alternador e não
  abas. O modo vive na PRESENÇA de `year` na query string, com `month`
  preservado nos dois — alternar ida e volta devolve o mesmo mês.

**As rotas são em português; os nomes de pasta seguem em inglês.** A URL é
superfície do produto e é lida por quem usa; pasta é código. Toda rota antiga
redireciona para a sucessora em `app.routes.ts`, e a ordem daquela lista é
obrigatória: `redirectTo` casa por prefixo.

## Organização de pastas

```
src/app/
├── core/               # auth guard, interceptors HTTP, serviços singleton
├── shared/             # componentes reutilizáveis (cards, gráficos, tabelas)
├── features/
│   ├── auth/            # login e registro
│   ├── dashboard/       # Início: patrimônio, mês, o que pede ação
│   ├── cash-flow/       # Lançamentos: transações, parcelas, orçamento
│   ├── investments/     # casca de Investimentos (abas) e a porta única
│   ├── portfolio/       # operações e posições — renda variável
│   ├── fixed-income/    # aplicações de renda fixa, simulação de resgate
│   ├── tax-report/      # Fiscal: apuração mensal e anual, exportação CSV
│   ├── projection/      # projeção por juros compostos (bloco)
│   └── settings/        # Ajustes: perfil e os cadastros de apoio
├── state/               # signals compartilhados de estado global
└── app.routes.ts        # lazy loading por feature
```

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

### Depois de escrever, o que está em memória é recarregado sozinho

As listas de raiz (contas, categorias, corretoras, ativos) vivem em signal porque o
cold start do Render torna caro recarregar a cada navegação. O preço disso é que
elas são lidas por telas que NÃO as escreveram — e **saldo e dívida são derivados
de lançamento e de operação**, escritos por outros serviços.

Isso já mordeu: em 25/08/2026, salvar uma compra de R$ 1.200,00 em 12x deixava
Faturas dizendo "Dívida no cartão R$ 0,00" ao lado de uma fatura de R$ 100,00. A
invalidação era manual — três `list()` na mão no app inteiro — e o esquecimento não
quebrava teste nenhum: a tela renderiza igual, só que com o número de antes.

Hoje quem garante é o **`refreshOnWriteInterceptor`**: TODA escrita bem-sucedida
recarrega TODOS os caches registrados no `CacheRegistry`. Consequências:

- **Não escreva `list()` na mão depois de gravar.** Vira uma segunda busca pela
  mesma resposta.
- **A exceção é que precisa ser escrita**, em `SEM_EFEITO_EM_CACHE` — rota de
  sessão, simulação, conferência de importação e **o perfil** (`/users/me`:
  `PATCH` aceita só o nome, e nome de usuário não entra em conta, categoria,
  corretora nem ativo — sem a isenção, editar o próprio nome pagaria o cold
  start para reconfirmar quatro listas que não mudaram). Uma rota de escrita nova, de uma
  feature que ainda não existe, já nasce coberta, e isso é a propriedade: o padrão
  é invalidar.
- **`GET` sai antes de tudo**, e é o que impede o laço — a recarga é uma leitura.
- Cache novo em `core/` implementa `ServerCache` e se registra no construtor;
  `refreshAfterWrite()` é no-op enquanto a lista nunca foi carregada, senão o
  `POST /auth/login` buscaria contas antes de existir sessão.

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

## Ids são INTEIROS, e onde isso quebra em silêncio

A API trocou uuid por inteiro sequencial em todas as tabelas. Nada mudou de
caminho, verbo ou campo: `/accounts/42`, `"id": 42`, `{"accountId": 42}`,
`?accountId=42`, `custodianIds: {"XP": 42}`. Id malformado continua 400, agora
pelo `ParseIntPipe`.

**A conversão mora em `shared/format/id.ts`, e só ali.** `toId` (texto → id ou
`null`), `requireId` (estoura em vez de devolver `NaN`/`0`) e `idToControl`
(id → texto de controle). Espalhado como `Number(x)` em cada tela, o próximo
formulário nasceria sem.

**`toId` valida por FORMATO antes de converter**, porque as coerções da
linguagem inventam id: `Number('')` é `0` — um id plausível que apagaria a
coisa errada — e `Number(' 42 ')` é `42`. Uuid, `'4.2'`, `'42x'` e vazio viram
`null`.

**Quatro superfícies devolvem TEXTO e o TypeScript não vê nenhuma:**

1. **Rota** — `paramMap.get('id')` é `string | null` mesmo com id numérico na
   URL. Sem conversão, `conta.id === accountId()` é falso sempre: a lista
   carrega, a tela não quebra, e o recorte só não é reconhecido.
2. **`===` não converte.** É o mesmo defeito visto de outro ângulo, e o pior
   caso está em `operation-edit-payload.ts`: com `"42" !== 42` dando diferente
   SEMPRE, o corpo passaria a levar `cashAccountId` em toda edição — inclusive
   nas que só mexem na quantidade —, e seletor vazio vira `null`, que APAGA a
   transferência vinculada.
3. **`<select>`** — medido, e o resultado decidiu o desenho: com
   `<option [value]="c.id">` numérico e `formControlName`, o Angular é
   BASEADO EM TEXTO ponta a ponta. Controle com `'42'` seleciona a opção
   normalmente, e ao escolher o controle recebe `"42"`, string. Por isso os
   controles guardam TEXTO e a conversão fica nas bordas: `idToControl` ao
   preencher, `requireId` ao montar o corpo. Não há `compareWith` a escrever.
4. **`localStorage`** — a sessão gravada antes da migração aponta para nada. O
   `TokenStorageService` DESCARTA na leitura o que tem `user.id` não inteiro,
   sem ida ao servidor, e a tela de login diz o que aconteceu. É fluxo
   esperado de migração, não erro: sem isso a tela abriria "logada" e cada
   bloco tomaria 401 por conta própria, com uma mensagem de erro por bloco.

**A chave de `custodianIds` continua sendo a grafia EXATA do arquivo.** Só o
VALOR virou inteiro. Há teste que mata a mutação que normaliza a chave.

⚠️ **A API ACEITA id em string no corpo — medido, não deduzido.** Rodando o
DTO compilado pelo mesmo `ValidationPipe` (`transform: true`) com
`@Type(() => Number)`: `{"accountId": "42"}` é convertido para `42` e PASSA.
Só uuid e decimal são recusados com 400. Ou seja, mandar string não estoura no
envio — o defeito aparece depois, em toda comparação de id na tela. Por isso as
asserções de payload nos testes são de TIPO (`typeof === 'number'`), e não só
de valor: `toBe(42)` já reprova `'42'`, mas o `typeof` diz por quê.

**Nos testes, id de fixture é número.** Fixture com string continuaria passando
com o código antigo — e teste que passa com o código antigo não testa a
conversão.

## Caixa: contas, transferência e a ponte com investimento

O produto responde "quanto eu tenho", e não só "quanto entrou e saiu". Quem
sustenta isso são as **contas de caixa** — e um punhado de regras que a UI
precisa respeitar, todas verificadas contra a produção.

**Conta é obrigatória em todo lançamento.** Sem conta cadastrada não se lança
nada: o estado vazio de Lançamentos manda cadastrar conta em vez de oferecer o
formulário, e os primeiros passos da Início pedem a conta antes do lançamento.

**O saldo inicial trava no primeiro lançamento.** Ele é o único valor de caixa
que o sistema não deriva. Com histórico, `PATCH` com `initialBalance` ou
`initialDate` responde 409 — reescrevê-lo deslocaria o saldo atual inteiro sem
deixar rastro, e a correção certa é um lançamento de ajuste. A tela mostra os
campos desabilitados COM a razão, em vez de escondê-los.

**Pago antes do `initialDate` não entra no saldo**, e a diferença nunca é
silenciosa: vem em `disregardedBeforeInitialDate` e a tela de contas mostra
numa linha própria.

**Conta com lançamento não se exclui** (409, arquive), e **conta com saldo não
se arquiva** (409) — arquivada sai do total consolidado, e o dinheiro sumiria
do "quanto eu tenho" sem ter sido gasto. A recusa oferece a transferência.

**Transferência não é receita nem despesa.** É o mesmo dinheiro mudando de
lugar: fica fora do gasto do mês e do relatório por categoria. Um registro só,
com origem e destino — não duas linhas. A tela diz isso de forma permanente no
formulário, e o resumo do mês na Início mostra uma linha "fora do resultado",
que é onde alguém procuraria.

**A ponte com investimento** é o `cashAccountId` OPCIONAL na operação. Com ele,
a compra debita a conta e a venda credita, gerando uma transferência vinculada:

- **Aportar não é gastar** — o movimento é TRANSFER, nunca EXPENSE. Se fosse
  despesa, o gasto por categoria ficaria inutilizável em qualquer mês com
  aporte.
- **O valor movimentado inclui as taxas** (é o desembolso real) e por isso
  DIFERE da base de custo da posição. Os dois números são diferentes de
  propósito; a tela diz isso onde a conta é escolhida.
- **Dividendo e JCP não aceitam conta** (400): provento é dinheiro novo, não o
  mesmo dinheiro mudando de lugar. O campo só aparece em compra e venda.
- **A linha vinculada é imutável em Lançamentos**: editar, desfazer pagamento e
  excluir respondem 409 apontando `/operations/:id`. A tela não oferece nenhum
  desses caminhos, e marca a linha com link para a operação.

**Dois campos podem ser nulos, e o nulo tem significado**, não é dado faltando:

- `categoryNameSnapshot` é nulo em transferência (não há categoria).
- `accountId` é nulo do lado de fora do caixa — numa venda o dinheiro vem do
  investimento, que não é conta nenhuma. A tela escreve "Investimento", nunca
  um traço.

## Lançamentos — chips, sigla, e o parâmetro que não era mandado

⚠️ **`accountId` NUNCA CHEGAVA À API, e o defeito era mudo.**
`TransactionFilters` declara o campo, a tela o passava para
`TransactionsService.list`, e o método montava `month`, `status`, `type` e
`categoryId` — **todos menos este**. A lista voltava com o mês INTEIRO enquanto
a tela escrevia "Mostrando só o que passou em X" por cima dela: a tela
afirmando um recorte que não existia. Nada estourava, nada ficava vermelho, e
só quem conferisse linha a linha perceberia — por isso durou. Achado em
02/09/2026 ao ligar os chips; anterior à troca de ids. Há teste, e o mutante
que remove o parâmetro o derruba.

**OS CHIPS: três vão para o servidor, um fica no cliente.** Despesas, Receitas
e Pendentes são `type` e `status`, que já existiam no contrato e nunca tinham
consumidor.

⚠️ **"Cartão" é o único filtrado no CLIENTE, e isso exigiu conferir a forma da
resposta.** A API recorta por `accountId`, que é UMA conta; com dois cartões,
"compras em qualquer cartão" não é expressável lá. Filtrar aqui só é honesto
porque `GET /transactions` devolve `Transaction[]` **inteiro, sem paginação** —
conferido no serviço. Numa resposta paginada isto filtraria a PÁGINA e diria
que filtrou o mês, que é a classe de defeito que esta base mais recusa. **Se a
listagem virar paginada, este filtro tem que ir para o servidor no mesmo dia.**
O chip some quando não há cartão: filtro que nunca casa ensina a ignorar a
régua.

⚠️ **O MESMO DEFEITO DE `<select>` EXISTIA EM FATURAS**, no seletor de cartão, e foi
corrigido junto em 02/09/2026 com a mesma técnica.

⚠️ **O SELETOR DE CONTA NÃO REFLETIA A URL, e era o mesmo defeito mudo do
parâmetro acima — outra causa.** Com `?accountId=3` o controle mostrava "Todas
as contas" enquanto a lista e a frase abaixo dela estavam certas: só ele
mentia. **A causa é ORDEM DE RENDERIZAÇÃO, não conversão de tipo** — foi a
primeira hipótese, e `idToControl` não teria resolvido. O `[value]` do
`<select>` é aplicado na passada de atualização do ELEMENTO, e as `<option>` do
`@for` só existem depois: o navegador recebe `select.value = "3"` sem nenhuma
opção na mão e descarta. Este era o único `<select>` do app fora de um reactive
form, e por isso o único exposto a isso.

A correção é declarar a seleção na PRÓPRIA opção (`[selected]`), que não
depende de quem renderiza primeiro. Há dois testes — com recorte e sem — e o
mutante que devolve o `[value]` derruba o primeiro. Achado em 02/09/2026, ao
medir os três cards.

**A SIGLA VEM DA CATEGORIA, não da descrição.** Derivada do texto da linha, ela
mudaria a cada lançamento do mesmo tipo e viraria ruído; da categoria, ela
agrupa. Transferência não tem categoria e leva `TR`. É decorativa
(`aria-hidden`): o nome da categoria está na coluna ao lado, e anunciá-la faria
o leitor de tela soletrar "ME" antes de cada descrição.

**O QUE FICOU FORA, e por quê:**

- ~~**Os três cards Entrou/Saiu/Sobrando**~~ — **FEITO em 02/09/2026.** A API
  passou a aceitar `accountId` e `categoryId` no resumo, e com isso os cards
  puderam nascer espelhando a lista. Ver "Os três cards de Lançamentos" logo
  abaixo, inclusive os dois chips que a rota não expressa e que a tela declara
  em vez de fingir.
- **O agrupamento por dia** — depende do recorte por data de COMPRA, que a API
  não tem. Uma compra em 24x gera 24 competências com o mesmo `paidAt`.
- ⚠️ **A tabela NÃO virou lista de duas alturas por inteiro.** A sigla entrou e
  a linha ganhou altura, mas a coluna Categoria continua coluna: ela carrega o
  selo de transferência, o de investimento com link para a operação e o ponto
  de cor, e dobrá-la numa linha de meta junto com o resto exigiria refazer essa
  lógica. **Declarado, não feito.**

### Os três cards de Lançamentos (02/09/2026)

`SummaryStripComponent`, acima da régua de chips. Ele chama
`GET /transactions/summary` com os MESMOS `month`, `accountId` e `categoryId`
que a lista está usando — é a razão inteira de existir, e o motivo de ter
esperado a API.

⚠️ **DOIS DOS CINCO CHIPS A ROTA NÃO EXPRESSA, e a tela DIZ isso.** O resumo
aceita mês, conta e categoria; não aceita `type`, `status`, nem "qualquer
cartão" (que é filtro de cliente, porque a rota recorta UMA conta). Com um
desses chips ligado, os números continuam sendo do mês/conta/categoria e o
rodapé do card afirma, em negrito, que o filtro selecionado não entra neles.

**Somar as linhas da lista no cliente estava fora de questão** — é exatamente o
que o endpoint de resumo existe para evitar, e é regra do projeto.

**A POSIÇÃO É ARGUMENTO, não estética:** os cards ficam ACIMA dos chips e
ABAIXO do seletor de mês e de conta. A tela desenha a própria fronteira — o que
está acima dos cards vale para eles, o que está abaixo não. A frase do rodapé
existe para quem não lê layout.

**No erro, o número some.** Manter o valor antigo deixaria na tela o total do
recorte anterior sob os filtros novos, que parece atual e não é. Durante o
recarregamento ele fica esmaecido, sem piscar para vazio.

### A APROXIMAÇÃO AO PROTÓTIPO (05/09/2026) — o cabeçalho, a cápsula do mês e o carimbo

Comparação card a card com `design/export/desktop-lancamentos.html` e
`mobile-lancamentos.html`. **A fonte é o HTML EXPORTADO, não a captura de
`design/telas`** — as duas divergem na banda de números do telefone (a captura
põe os três dentro de UM cartão lado a lado; o export manda
`.mobile .band { grid-template-columns: 1fr }`), e quem vale é o export.
**Nenhuma rota, chamada, payload ou regra de produto mudou.**

⚠️ **O CABEÇALHO TINHA CINCO CONTROLES ONDE O PROTÓTIPO TEM DOIS** — 880px
medidos, e no estreito (386px) quatro linhas empilhadas, **199px de cromo antes
do primeiro dado**. Duas coisas saíram, e as duas por arquitetura de informação:

- **O recorte por conta desceu para a régua de chips.** A nota antiga dizia que
  separá-lo do mês "faria um parecer filtro e o outro navegação" — e é
  exatamente isso que eles são: o mês NAVEGA (troca o período da tela inteira),
  a conta FILTRA (recorta dentro do período). Vestidos igual, no mesmo posto, a
  tela dizia que eram o mesmo eixo. A fronteira que os três cards desenham não
  mudou: mês, conta e categoria continuam entrando no resumo, e é o rodapé do
  card que declara o que os chips não expressam.
- **"Transferir entre contas" virou `ghost`.** Dois botões cheios lado a lado
  davam duas ações primárias; a primária desta tela é lançar. E
  "Novo lançamento" virou **"Novo"**, que é o rótulo do protótipo — legível
  porque o `<h1>` a centímetros dele diz de que a tela trata. Medido depois:
  fileira de **880px → 531px**, cabeçalho no estreito de **199px → 157px**.

⚠️ **O SELETOR DE MÊS ERA UM SEGUNDO TÍTULO, e isso valia para QUATRO telas.**
`app-month-picker` é compartilhado com Fiscal, Orçamento e a série de
patrimônio. O gatilho saía em **22px/700** a um degrau do `<h1>` de 28px, e as
duas setas eram `appButton="secondary"` — três controles soltos sobre o fundo
da página onde o protótipo tem UM objeto. Hoje é a cápsula do `.stepper`:
afundada, raio de pílula, setas nuas que só acendem no hover, gatilho em
`--text-base`/500.

- **O afundado NÃO é superfície nova.** `--glass-sunken` já é o chão de
  controle desta base — o `.chip`, as pílulas de mês de Faturas, e o `:hover`
  que este mesmo gatilho já usava. O que mudou é que ele passou a valer sempre.
  Nenhum hex foi tocado; as contas seguem em `docs/decisoes/cor.md`.
- **A cápsula é a geometria do estado escolhido**, como o chip ligado e a aba
  da subnav — um jeito só de dizer qual recorte está aberto.
- ⚠️ **`padding: 3px` do protótipo NÃO entrou**: está fora da grade de 4, e
  `spacing-grid.spec` o acusou nominalmente. Virou `--space-1`, o mesmo
  deslocamento de ±1px que a tabela de mapeamento já registra. O `gap: 2px`
  ficou — é espessura de junta, e a varredura o isenta.

⚠️ **`.figures .stat.is-lit .ui-stamp` ERA CÓDIGO MORTO, e o defeito era o que
ela não fazia.** `.ui-stamp` já é `--chrome-accent` no global (`_base.scss`),
então pintar o carimbo do "Sobrando" de âmbar não mudava nada: os TRÊS saíam
âmbar, medido na tela. E o `.stat--lit` do protótipo existe justamente para
singularizar o terceiro — apagada a distinção, o único separador entre os cards
era o corpo do número, e a metade que o protótipo põe na COR não estava lá. Os
dois que não fecham voltaram ao carimbo apagado.

**A terceira variante da sigla entrou** (`.sigla--mute` do protótipo, aqui
`is-muted`), e ela é **cromo a menos, não informação a mais**: quem diz a
situação continua sendo a palavra na coluna da direita. O que ela faz é tirar o
âmbar de uma linha que ainda não aconteceu — sem ela, numa lista só de
pendentes (o estado medido em setembro) as 19 linhas saíam todas em âmbar
cheio. O raio caiu de `--radius-lg` (14px) para `--radius-md` (10px, o do
protótipo): numa forma de 32px, 14px já lê como cápsula e não como ladrilho.

#### O que a passada mediu, e os dois falsos positivos novos

| medição (1680px, tema escuro)              | valor                                              |
| ------------------------------------------ | -------------------------------------------------- |
| fileira do cabeçalho                       | 880px → **531px**                                  |
| cabeçalho no estreito (386px)              | 199px → **157px**                                  |
| prosa acima de 78 caracteres/linha         | **0**                                              |
| rolagem horizontal / elemento largo demais | **0 / 0**                                          |
| sigla apagada, contraste                   | 4,66:1 escuro · 5,20:1 claro                       |
| gatilho do mês sobre a cápsula             | 17,02:1 escuro · 14,77:1 claro                     |
| seta do mês sobre a cápsula                | 8,85:1 escuro · **4,75:1 claro** (o mais apertado) |
| carimbo Entrou / Sobrando                  | 5,82 e 9,75 escuro · 5,63 e 9,22 claro             |

⚠️ **O `.day` ACUSA ~1090px DE VÃO NA VARREDURA, E NÃO É DEFEITO.** O rótulo do
dia e o total dele são as duas pontas de um cartão de 1312px, e o total é
CABEÇALHO DA COLUNA de valores — pôr teto nele o traria para o meio do cartão,
longe da coluna que ele encima. **É o quarto falso positivo conhecido do
instrumento**, ao lado do cabeçalho de página, do cabeçalho de `<app-card>` e da
linha já limitada em 34rem.

⚠️ **E o total do dia fica 32px À DIREITA da coluna de valores** — ele alinha com
a DIVISA (1475px medidos), não com o `.val` (1443px), porque a divisa vem depois
do valor na linha. **O protótipo tem exatamente o mesmo deslocamento**, e por
isso não foi mexido: seria a tela divergindo do desenho para consertar o
desenho. Fica anotado para não ser "consertado" numa passada futura, como quase
aconteceu com `orderedMonths`.

⚠️ **A SUÍTE ESTAVA COM 28 TESTES VERMELHOS NO `HEAD`** (commit `0ae2f9f`), em
`invoices`, `month-block`, `spending-block`, `limit-bar` e nas guardas
`spacing-grid` e `vocabulario` — as duas últimas por violações em
`invoices.component.scss:146-147`. **Esta rodada não mudou esse número**: o
conjunto de falhas antes e depois é IDÊNTICO, conferido por `comm` sobre as duas
listas. Fica registrado porque guarda vermelha não guarda nada — enquanto
`spacing-grid` estiver assim, ela não avisa sobre espaçamento novo de ninguém, e
foi preciso ler a saída dela à mão para achar o `3px` desta rodada.

## "Para onde foi" — o gasto do mês por categoria (02/09/2026)

`SpendingBlockComponent`, na coluna esquerda da Início, abaixo do saldo e da
fatura. Ele fecha a coluna que o comentário do `dashboard.component.html`
registrava como deformada — 271px contra 753px — justamente porque este bloco
não existia.

**A leitura da coluna vira "tenho / devo / gastei".** Saldo e fatura são
dinheiro PARADO; este é dinheiro que JÁ FOI.

**ZERO CHAMADA NOVA.** `byCategory` viaja dentro do resumo do mês que o bloco
vizinho já carrega. É o que torna o card barato o bastante para ficar sempre
visível em vez de atrás de um clique — e o teste que prova isso é um
`http.verify()` depois de renderizar.

### ⚠️ A barra usa TODAS as fatias; a legenda só nomeia as maiores

O agrupamento "Outras N" é de LEGENDA. Os segmentos da cauda continuam
desenhados um a um, com as cores deles, e o valor delas continua somado na
linha agrupada. Esconder a cauda seria a tela recriando o top-N que a API se
recusou a fazer, e a barra deixaria de somar o total sem nada denunciando.

**Isso nasceu de um bug, e o bug é instrutivo.** Na primeira versão a fatia
agrupada era devolvida na MESMA lista das individuais, e o template desenhava a
lista inteira: a cauda entrava na barra duas vezes e a largura passava de 100%.
Um teste de largura pegou; no olho, com uma cauda pequena, teria passado.
Barra e legenda respondem coisas diferentes — proporção e leitura — e por isso
são dois `computed`, não um.

### ⚠️ `closes` manda: sem ele, sem barra

Quando a API diz que as partes não fecham com o total, o card mostra o total e
NÃO desenha a barra. Uma proporção sobre um todo que não é o todo é número
mentindo com aparência de rigor, e barra empilhada parece exata por construção
— quem olha não teria como desconfiar.

O teste da regra mira o TEMPLATE, e a distinção custou uma medição: há guarda
nos dois lados (no `computed` e no `@else if`), e mutar só o `computed` NÃO
derruba teste nenhum, porque o template já barra. Guarda dupla é defensável;
teste que mira a redundante e não o que decide, não.

### As três formas de categoria na tela

- **Arquivada**: aparece, com selo, e com a cor dela. Some da barra e o total
  deixa de fechar.
- **Excluída** (`orphaned`): nome congelado, sem link — um link para
  `categoryId=null` devolveria a lista inteira dizendo que é daquela categoria.
  Cor neutra, porque inventar uma a faria parecer categoria comum.
- **Só com lançamento cancelado**: total zero, não vira segmento. Não é
  "esconder": não há o que esconder de um zero, e um segmento de 0% seria
  invisível com o total contando com ele.

### `sumCents` — e o teste que quase teve nome de garantia

A soma da fatia "Outras N" é a única aritmética de dinheiro do front, e é feita
em CENTAVOS INTEIROS.

⚠️ **A justificativa NÃO é "senão o float erra".** Medido em 02/09/2026:
`reduce` com `Number` e `toFixed(2)` dá o MESMO resultado em 2,8 milhões de
casos aleatórios em magnitude de app — zero contraexemplo, porque o `toFixed`
absorve um erro que só passa de meio centavo em escalas que este app não
alcança. O que sustenta a versão inteira é a regra do projeto (dinheiro não
passa por `number` do JS) e não depender de o arredondamento final salvar a
conta.

**O teste foi reescrito por causa disso.** A primeira versão se chamava "sem
erro de ponto flutuante" e a implementação com float PASSAVA nela — a forma de
teste vazio que o CLAUDE.md da API cataloga cinco vezes, a perigosa, a que tem
nome de garantia e faz quem lê parar de verificar. Agora ele afirma o contrato:
aritmética exata de centavos, sinal, escala de saída, e que o resultado volta a
ser entrada válida.

## Cartão de crédito

Cartão é um **tipo de conta** (`CREDIT_CARD`), com `closingDay` e `dueDay`
obrigatórios — a API recusa cartão sem eles e recusa os dois em conta de
caixa, 400 nos dois sentidos.

**A rota da compra é outra, e quem escolhe é a tela.**
`POST /transactions/card-purchase` recebe `purchaseDate` e RECUSA
`competenceDate` e `dueDate`, que derivam da regra de fechamento.
`POST /transactions` com `accountId` de cartão responde 400 apontando a rota
nova — e esse 400 nunca pode chegar ao usuário: quem sabe o tipo da conta é o
front, e mandar pela rota errada seria transformar regra conhecida em erro de
runtime. A resposta é um ARRAY, uma linha por parcela, **todas PAID**.

**Os dois números que surpreendem, e que a tela explica lado a lado:**

- **A dívida do cartão** é tudo o que foi comprado e não pago, incluindo as
  parcelas futuras: no cartão, a compra parcelada compromete o limite inteiro
  no dia da compra. Uma compra de 1.200 em 12x mostra 1.200 de dívida.
- **A fatura do mês** cobra só a parcela dela: 100. Os dois estão certos, e
  esconder um do outro faz parecer erro de conta.

**A FATURA É A TESE DA TELA; A DÍVIDA É O FECHAMENTO.** Os dois números
continuam obrigatórios lado a lado — esconder um do outro é o que faz parecer
erro de conta —, mas eles não têm o mesmo peso. Os dois eram `is-apurado`, com
a dívida PRIMEIRO, e isso contradizia a hierarquia que a Início já usava: a
fatura corrente é o número que se paga agora, a dívida responde outra pergunta.
Hoje a fatura vem primeira e no posto apurado (36px medidos), a dívida a segue
em fechamento (22px), razão de corpo 1,64. A troca passou sem derrubar teste
nenhum, o que era o defeito atrás do defeito — há agora dois testes, sobre o
POSTO e sobre a ORDEM de leitura, e o mutante que devolve a dívida ao apurado
derruba o primeiro.

**A TELA É DE DUAS COLUNAS, e elas resolvem ALTURA — não comprimento de
linha.** A tese à esquerda (fatura, dívida e a faixa de meses, em BANDAS
separadas por fio), o ledger à direita. Os dois números saíram de colunas
irmãs: lado a lado eles liam como PAR, que é o que a hierarquia
fatura-tese/dívida-fechamento recusa; empilhados, a ordem de leitura passa a
dizer o mesmo que os postos. Os postos não mudaram, e os dois testes que os
guardam continuam de pé — foram eles que pegaram a renomeação de `.two` para
`.bands`.

⚠️ **`align-items: start` no grid, e o motivo é um defeito do protótipo.** Lá o
grid estica os dois cartões à mesma altura e o da esquerda ganha ~200px de
vazio no rodapé. Aqui cada cartão tem a altura do próprio conteúdo.

⚠️ **As pílulas de mês passaram a usar `--surface-sunken`.** Elas entraram para
DENTRO do cartão, e em `--surface-card` ficavam da cor exata do fundo atrás
delas — só a borda as separava.

⚠️ **OS LADRILHOS DE ÍCONE DO PROTÓTIPO NÃO ENTRARAM.** Todo cabeçalho de card
lá tem um quadrado arredondado com ícone (Phosphor, via CDN). O app não tem
sistema de ícone nenhum, e escolher um é decisão de SISTEMA — qual conjunto,
custo de bundle, como carrega — não de Faturas. Desenhar SVG solto aqui criaria
o segundo vocabulário de ícone, que é a mesma classe de erro do segundo cartão.
Fica pendente para uma rodada própria, antes das telas que dependem mais dele.

**A convenção da fatura vem no payload** (`convention.identifiedBy`,
`closingRule`, `isNot`) e é RENDERIZADA como veio — mesma regra do `answers`
da série. "Fatura de outubro" é ambíguo: pode ser a que fecha ou a que vence
em outubro, e as duas leituras diferem por um mês inteiro de compras.

**DOIS REGIMES NA MESMA LISTA, e a tela declara qual está olhando.**
Lançamento em conta aparece no mês em que acontece; compra no cartão, no mês
da FATURA. Medido na produção em 25/08/2026, com fechamento 4 e vencimento
11: as quatro compras feitas entre 14/08 e 25/08 tinham todas competência
setembro, e a Início dizia "Nada lançado em agosto de 2026" — verdadeiro no
vocabulário do app e falso para quem gastou R$ 535 naquele mês. Três lugares
tratam isso, e nenhum deles recalcula a regra de fechamento:

- **A Início não afirma vazio quando existe cartão.** O bloco do mês consulta
  só a EXISTÊNCIA do cartão (nenhuma chamada nova) e troca a frase. O valor da
  fatura NÃO é repetido ali: ele já está no bloco de saldo, logo acima, e o
  mesmo número duas vezes na mesma tela é o que faz parecer erro de conta.
- **Lançamentos declara o regime de forma permanente**, acima da lista, para
  quem tem cartão. Não é aviso — é o que a tela é. Um cabeçalho de mês só,
  sobre dois regimes, promete o que não entrega.
- **Depois de salvar, a tela diz em qual fatura caiu**, com o
  `competenceDate` que veio na RESPOSTA, e oferece ir para lá. Fica muda
  quando tudo caiu no mês visível: aviso que aparece sempre deixa de ser lido.

**NOMEAR A FATURA ANTES DE SALVAR DEPENDE DE A API DIZER QUAL É.** A tela
poderia calcular o destino a partir de `closingDay`/`dueDay`, que ela já tem
— e não faz, de propósito. Seria a quarta ocorrência da regra do `answers`
resolvida ao contrário: quando a API sabe a resposta, o front RENDERIZA a
dela; recalcular cria uma segunda fonte de verdade que continua afirmando a
regra antiga no dia em que a API mudar a dela. O caminho certo para fechar
isso é a API devolver a fatura de destino num preview do
`POST /transactions/card-purchase` (ou rota irmã) — aí a tela nomeia antes de
salvar, renderizando, não calculando. Enquanto não existir, o formulário
explica a regra sem nomear o mês, e quem nomeia é a resposta do salvamento.

**`closingRuleChangeWarning`** volta do `PATCH /accounts/:id` quando o dia de
fechamento muda. Ele diz o que mudou e o que NÃO mudou — lançamento existente
não é reatribuído. Tratado como o `staleMonthsWarning`: visível, nunca
escondido.

**O ESTORNO TEM ENTRADA PRÓPRIA**, e não fica escondido atrás de "Receita" —
no cartão, receita não existe: o que volta é dinheiro que já foi gasto ali.
Medido contra a produção em 24/08/2026, com fechamento 25 e vencimento 5:

- **Ele cai na fatura da PRÓPRIA data, não na fatura aberta.** Estorno em 20/08
  (antes do fechamento) foi para a fatura de setembro; em 26/08, para a de
  outubro. É a mesma regra de fechamento da compra, e pode acertar uma fatura
  já fechada.
- **Exige categoria de RECEITA**: com a de despesa a API responde 400 `"O tipo
da transação não corresponde ao tipo da categoria"`. O formulário já só
  oferece as do tipo certo, então esse 400 não chega ao usuário.
- **A API ACEITA estorno parcelado** — um de 30,00 em 3x virou 10,00 em três
  faturas. A tela NÃO oferece: ninguém pede isso, e o caminho perigoso é
  herdar o "Parcelar" marcado de uma compra e partir a devolução em silêncio.
  Trocar para estorno desliga o parcelamento.
- **A fatura pode ficar NEGATIVA** quando o estorno passa das compras do mês.
  É crédito a favor, não dívida: a tela diz isso e não oferece pagamento —
  sem a guarda, o botão mandaria uma transferência de valor negativo.

**Competência e vencimento saem do formulário no cartão, estruturalmente.**
Não é `[hidden]`: os controles são desabilitados, o que os tira da validação e
do `value`. Escondidos com `Validators.required` ativo, eles só não travavam o
envio porque nasciam pré-preenchidos — disciplina, não garantia. Há teste pelo
negativo, que apaga os dois e exige que a compra saia mesmo assim.

**A faixa de meses das faturas é cortada, com o resto declarado.**
`GET /invoices` devolve todos os meses e a lista cresce um item por mês para
sempre — uma compra em 12x abre doze de uma vez. Aparecem os 12 mais recentes e
um botão que diz quantos ficaram de fora; corte silencioso pareceria "não tenho
fatura mais antiga".

**DÍVIDA DECLARADA — três frases da API nunca vistas vindo dela.** É uma
classe só, e ela só se fecha contra a PRODUÇÃO: campo cujo formato não se
conhece, tratado no escuro, é tela escrita contra suposição.

- O **`retroactiveWarning`** nunca foi reproduzido.
- O aviso de mudança de **`dueDay`** também não foi exercitado: o
  `closingRuleChangeWarning` documentado acima é o do dia de FECHAMENTO, medido;
  o do vencimento não. Se algum dos dois vier, hoje ele é descartado em silêncio.
- ⚠️ O **`percentRefusedBecause`** do ganho mensal (ver "Os QUATRO estados"),
  acrescentado em 09/09/2026. A tela o renderiza como veio e foi validada contra
  FIXTURE local, não contra a produção: a frase que apareceu na medição é a que
  eu escrevi. Se a real citar rota, vier com mês em ISO cru (`2026-07`) ou for
  longa demais para o slot, isso só aparece contra a API de verdade. **Diferença
  em relação aos dois de cima:** este caminho tem tela e teste — o que falta é a
  REDAÇÃO medida, não o tratamento.

**Saldo de cartão é negativo, porque é dívida.** O consolidado
(`GET /accounts/summary`) separa `totalBalance` (só caixa) de
`creditCardDebt`, e a tela **não soma os dois**: uma coisa é o que se tem,
outra é o que se deve.

### Limite do cartão (02/09/2026)

Campo **opcional** no cadastro do cartão e uma barra de uso na Início e em Faturas.
`LimitBarComponent` é um componente só para as duas telas — o mesmo número com as mesmas
ressalvas, e duas implementações divergiriam na primeira mudança de texto.

⚠️ **O NÚMERO DA BARRA NÃO É `creditCardDebt`.** O consolidado aplica um corte pela data em
que o cartão entrou no app; a barra usa `limit.committed`, que é a soma das faturas. Medido
na API: um cartão cadastrado hoje com compras anteriores dava dívida R$ 0,00 e R$ 1.800 em
faturas abertas. **A tela não pode trocar um pelo outro.**

**E os dois convivem no mesmo card da Início**, o que exigiu uma linha a mais: com a barra
marcando R$ 2.500,00 logo abaixo de "Dívida total R$ 1.700,00", nada explicava a diferença.
A frase só aparece quando há compra desconsiderada — sem ela os dois números são iguais e
não haveria o que explicar. Usa o MESMO `soleCardDisregarded` que o caso `-1` já usava.

**Passar de 100% é ESTADO NORMAL, e a barra trava.** Rotativo, limite que o emissor subiu,
cadastro velho — as três causas dão o mesmo número e nem o app nem a tela distinguem. A
largura vem travada da API; a porcentagem crua sai no texto (125% no caso medido) e o tom é
**âmbar de atenção, nunca vermelho de erro**: pintar de erro afirmaria a leitura mais dura
como se fosse a única. Há um terceiro tom, `tight`, a partir de 80% — quando o limite
aperta, o número que importa é o que SOBRA, e a barra é o único aviso antes do estouro.

**Sem limite cadastrado a barra NÃO é desenhada** — nem vazia, nem em zero: as duas leriam
como afirmação ("folgado", "esgotado") sobre um número que não existe. O componente **não
aceita `null`** de propósito, para não convidar a renderizar o nada; quem decide é o `@if`
da tela. Em Faturas entra no lugar uma OFERTA que diz o ganho e não pede nada; na Início não
entra coisa alguma, porque uma tarefa administrativa não ocupa o lugar de um número na tela
mais nobre.

**Na Início a barra só aparece com UM cartão.** Com dois, um "limite total" somaria
denominadores diferentes — e se um deles não tiver limite, o denominador é falso com o
numerador contando os dois. Faturas mostra a barra de cada cartão separada.

`dense` esconde só a RESSALVA longa (o texto do piso), nunca os números.

### ⚠️ Três defeitos pré-existentes achados no caminho, dois deles não corrigidos

O limite passa por cima do campo "Dívida inicial" do cartão, e foi ao medir o round trip
dele que estes apareceram. **Nenhum foi introduzido nesta rodada.**

1. **CORRIGIDO — a dívida inicial do cartão ia com o sinal trocado.** O campo se chama
   "Dívida inicial" e a API guarda `initialBalance`, que é um SALDO: dever R$ 2.000 é saldo
   −2.000. O formulário mandava `+2000`, que a API lê como CRÉDITO A FAVOR. Medido contra a
   API: cartão com dívida inicial 2.000 e uma compra de 500 devolvia
   `creditCardDebt: -1500,00`, quando a verdade é que se deve 2.500. A conversão agora mora
   numa fronteira só (`toApiBalance`/`toFormBalance`), com as duas direções juntas — em
   funções separadas, a próxima edição mexeria numa e esqueceria a outra.
2. **CORRIGIDO — `toApiDecimal` corrompia milhar redondo por um fator de mil.**
   `toDisplayDecimal("2000.00")` dá `"2.000"`, e sem regra de milhar essa string voltava para
   a API como DUAS unidades: abrir a edição de uma conta de R$ 2.000,00 e salvar sem tocar no
   campo gravava R$ 2,00. Com "1.000.000" era pior — nem decimal válido. **A regra não é
   nova**: é exatamente a exceção que `maskDecimalBR` já documentava e aplicava; faltava só
   na ponta de ESCRITA, e por isso o defeito só aparecia ao salvar. Há teste de ida e volta
   sobre escala de dinheiro, e o mutante que remove a regra derruba cinco testes.
3. **NÃO CORRIGIDOS — agora com seção própria: ver "DÍVIDA NOMEADA: `maskDecimalBR` não
   sabe sinal nem escala fina". A máscara descarta o sinal e erra abaixo do centavo.** `maskDecimalBR` reduz a parte inteira a dígitos, e o menos não é dígito:
   `toDisplayDecimal("-80.00")` dá `"80"`. Consequência real: abrir a edição de uma conta
   corrente em cheque especial de −R$ 80,00 mostra "80", e salvar grava +80 — a conta salta
   160 reais em silêncio. E abaixo de um centavo `decimalDot` só reconhece uma ou duas casas,
   então `"0.0035"` vira `"00.035"`, dez vezes o valor (atinge quantidade de CRIPTO, escala
   8). Os dois exigem dar ao `maskDecimalBR` um conceito de sinal e de escala, e ele roda a
   cada tecla em TODO campo de valor do app — raio próprio, decisão própria. Ficaram testes
   de CARACTERIZAÇÃO que afirmam o comportamento errado, para que a correção futura os
   derrube em vez de passar despercebida.

**O cartão não é atingido pelo (3)**: ali o campo é "Dívida inicial" e o positivo na tela é o
significado certo, por causa da inversão do item (1).

**Pagar fatura não tem rota nova**: é a transferência de sempre, com
`toAccountId` = cartão e `competenceDate` = mês da fatura. Esse vínculo é
**convenção de service, não garantia de banco** — errar o mês quita a fatura
errada em silêncio. Por isso a competência sai da fatura aberta na tela e
**nunca de um campo que o usuário digita**.

## Registro de operação — a ponte com o caixa e o `syncFields`

`syncFields()` monta o formulário por tipo: adiciona os campos de
`OPERATION_FIELDS[tipo]` e **REMOVE** todo controle que não seja base nem
campo do tipo. A lista de base era uma constante literal ao lado do laço, e
`cashAccountId` não estava nela.

O efeito, medido na produção em 27/08/2026: o campo "Conta do dinheiro"
renderizava, aceitava a escolha, e o controle era removido no CONSTRUTOR —
antes de qualquer interação. O `<select>` ficava sem as classes `ng-*` (sinal
de que `formControlName` não achou controle nenhum), `getRawValue()` não
trazia a chave, e **toda operação registrada pela tela nascia sem ponte com o
caixa**. Sem erro, sem 400, sem nada na tela: a compra simplesmente não
debitava a conta. Está assim desde que a ponte foi lançada.

**O conserto é de FORMA, não de campo.** `controlesBase` é derivado de
`Object.keys(this.form.controls)` no inicializador de campo — que roda ANTES
do `syncFields()` do construtor, com o grupo ainda intacto. Existiam duas
fontes de verdade para "quais controles a operação tem"; agora existe uma, e
controle novo no grupo entra na lista sozinho.

⚠️ **Mutante equivalente conhecido:** trocar a derivação por uma lista literal
que INCLUA `cashAccountId` não derruba teste nenhum — o comportamento de hoje
é idêntico. O valor da derivação é não poder divergir amanhã, e isso é
propriedade estrutural, não comportamental. Tirar o campo da lista, esse sim,
derruba cinco testes.

**Em tipo que não move caixa o campo sai da TELA, e o controle fica.**
Dividendo e JCP não aceitam conta (a API recusa com 400), então o `@if` do
template esconde o campo — e `syncFields` limpa o valor. O controle continuar
existindo é o que permite voltar para compra sem recriar nada.

## Correção de operação (`PATCH /operations/:id`)

Escopo estreito, o mesmo da API: quantidade, preço, taxas, data, observação e
a conta de caixa. **Ativo, corretora e tipo não são oferecidos** — a API os
recusa com 400 e a razão escrita, e o par (ativo, corretora) é a chave da
custódia e do preço médio. A tela diz que corretora errada se corrige
excluindo e registrando de novo, em vez de só omitir o campo.

**`null` LIMPA, ausente é "não mexe"** — em `fees`, `notes` e `cashAccountId`.
É a armadilha da feature, e o corpo é montado POR DIFERENÇA
(`operation-edit-payload.ts`), nunca com tudo o que o formulário tem na mão:
um `select` de conta vazio enviado por reflexo APAGA a transferência vinculada
e muda o saldo, em silêncio, para quem só quis corrigir a quantidade. Há teste
pelo negativo — editar só a quantidade não pode mandar `cashAccountId` — no
util e no DOM.

Dois corolários:

- A escala fixa da API (`"34.90000000"`) não conta como mudança: a comparação
  é textual (`sameDecimalText`), senão todo envio reenviaria preço e
  quantidade como se tivessem sido alterados.
- **A conta vinculada que não está entre as ativas ganha opção própria no
  seletor.** Sem ela o campo abriria vazio e a próxima correção mandaria
  `cashAccountId: null` — a ponte com o caixa morreria por causa de um item
  faltando numa lista.

**A resposta é `UpdateOperationResult`, e as três partes dela têm tela:**

- `snapshotStaleWarning` e `taxAssessmentWarning`, exibidos como vieram e com
  a ação ao lado (reconstruir a série; conferir a apuração do ano). Nenhum dos
  dois regrava nada — mesmo tratamento do `staleMonthsWarning` da série.
- `cashMovementChange` vira frase nos quatro casos; `NONE` não vira, porque
  dizer "nada aconteceu com o caixa" numa operação que nunca o tocou é ruído.
- `detachedFromImportBatch` marca a linha: ela saiu do lote e o desfazer da
  importação não a remove mais.

**As recusas são exibidas INTEIRAS.** O 400 de custódia revalida a série toda
e NOMEIA a venda futura que ficaria sem lastro, com data e id; truncar tiraria
a única parte que diz o que fazer. Idem para o 409 de conta arquivada, que
nomeia a conta.

**DÍVIDA QUITADA — os avisos não citam mais rota de API.** Era medida em
25/08/2026: o texto da API dizia "Rode POST /patrimony/snapshots/backfill" e
"confira GET /tax/report/annual", e a tela os renderizava como vieram (mesma
regra do `answers`), falando de endpoint com quem não tem terminal. O conserto
saiu no `aloca-api` em 28/08/2026, na origem, com uma varredura que lê o código
inteiro (`user-facing-text.spec.ts`) e falha se alguma mensagem de usuário
voltar a citar caminho. **A palavra `backfill` sozinha continua permitida lá**,
porque é nome de AÇÃO e esta tela casa `/backfill de MARKET/`... **e nem isso
sobreviveu**: aquela recusa deixou de existir em 30/08/2026 e a classificação
por texto foi substituída por status. Ver "O contrato mudou em 30/08/2026".

## Suspeita de evento corporativo — uma pergunta, e o peso visual diz isso

`corporateEventHint` vem em cada posição de `GET /portfolio/positions`
(`ratio`, `compatibleSplit`, `question`) ou `null`. A API compara preço médio
com cotação: razão perto de um inteiro (1:2 a 1:10, banda de ±2%) é compatível
com um desdobramento que a importação da B3 não trouxe — ela não traz evento
corporativo nenhum.

**É PERGUNTA, não diagnóstico, e o motivo é aritmético:** um desdobramento
1:2 não lançado e uma queda real de 50% produzem exatamente o mesmo número. Só
o histórico do papel distingue, e o sistema não o tem. Por isso `question` já
vem interrogativa, com a explicação alternativa dentro, e é RENDERIZADA COMO
VEIO — mesma regra do `answers` da série e do `valuationReason`.

**O peso visual é ESTRUTURA, não cor**, e a escolha tem duas recusas:

- **Nada de vermelho ou badge de erro.** Um sinal de erro ao lado
  contradiria um texto que existe justamente para não afirmar.
- **Nada de âmbar**, e esta é a menos óbvia. Nesta base o âmbar marca
  divergência MEDIDA — cobertura parcial da série do CDI, base mista do
  patrimônio: casos em que o sistema SABE que algo não fecha. Aqui ele não
  sabe de nada; tem duas leituras igualmente possíveis do mesmo número. Pintar
  de âmbar promoveria suspeita a fato conhecido e gastaria numa dúvida a cor
  reservada para "isto está incompleto de verdade".

O que ficou: linha própria logo abaixo da posição (a pergunta é sobre a razão
entre DUAS colunas e não cabe em nenhuma), texto em peso de nota, `role="note"`
e um filete à esquerda em `--border-strong` — cor de borda, que agrupa sem
classificar.

**`null` não gasta nada.** Sem hint não existe `<tr>`: a tela não reserva
espaço nem diz "sem suspeitas". Silêncio anunciado é ruído, e `null` é o caso
da esmagadora maioria das linhas.

⚠️ **A cor do filete não tem teste.** Trocá-la para `--negative` no SCSS não
derruba nada: o estilo é encapsulado do componente e o jsdom não resolve
`var(--negative)`, então nenhuma asserção de unidade distingue. Foi conferida
por MEDIÇÃO no navegador (`getComputedStyle` na nota renderizada). Quem mexer
na cor precisa refazer essa medição — o teste não avisa.

**O filete é fraco de propósito, e o número está aqui para não ser
"consertado":** medido na produção, 1,73:1 sobre o cartão no escuro e 1,52:1
no claro. Quem agrupa a nota à posição é a POSIÇÃO (linha logo abaixo) e o
RECUO de 12px; o filete só reforça. Subi-lo para 3:1 exigiria sair dos
neutros e o traço passaria a competir com os marcadores semânticos da tela —
que é exatamente o que esta nota não é. O texto, esse sim, é legível: 6,67:1
no escuro e 5,83:1 no claro.

⚠️ **`GET /positions/:assetId/:custodianId` também traz o campo, e nenhuma tela
o consome.** O front só usa a lista; não existe tela de posição individual.
Anterior a esta rodada.

## Cotação de mercado: cinco jeitos de o número mentir

A API passou a cotar ação brasileira. **Tudo aditivo** — nenhum campo removido,
renomeado ou com tipo alterado. O que a tela precisa saber fazer são cinco
coisas, e cada uma é um jeito de o número mentir se for feita errado.

**1. `marketValue: null` NÃO É ZERO, e a linha não some.** A posição é fato do
ledger: existe porque houve compra, e continua existindo com o provedor fora do
ar. Zerá-la faria o patrimônio encolher sem nada ter sido vendido; sumir com ela
esconderia patrimônio. A linha mostra o `totalCost` com a marca "sem cotação", e
a explicação é `valuationReason` — **texto DA API**. Inventar a frase aqui a
faria divergir no dia em que a API distinguir "provedor fora do ar" de "papel
desconhecido".

**2. `priceAsOf` é do PREGÃO, não da consulta.** Numa segunda de manhã é sexta.
`shared/format/quote-age.ts` formata isso, e **a data entra em TODOS os ramos,
inclusive no de hoje**: "hoje às 17:05" numa aba deixada aberta vira mentira na
virada do dia. A contagem é de dias de CALENDÁRIO, não de períodos de 24h —
sexta 18h para segunda 9h são 63 horas ("2,6 dias", que arredondaria para 3) e
três datas atrás no calendário.

**3. O número herói diz de que é feito.** `patrimonyComposition` traz
`pricedPositions`, `positionsAtCost`, `oldestPriceAsOf` e as frases de
`answers`/`doesNotAnswer`, renderizadas como vieram. Antes disso o bloco tinha um
parágrafo FIXO dizendo "posições entram pelo custo" — **ele passou a mentir no
dia em que a cotação existiu**, e é por isso que a frase agora vem da API, que a
monta conforme a carteira tenha ou não linha a custo. O carimbo sai de
`patrimonyBasis`, pela mesma razão.

**A idade do total é `oldestPriceAsOf`, a cotação MAIS VELHA** — a mais nova
diria que o número é fresco quando metade dele não é. A tela não procura o máximo
entre as linhas: usa o que a API escolheu.

**4. `valuation` por classe tem QUATRO valores**, e um mapa, não um ternário:
`MARKET`, `COST`, `MODEL` (renda fixa, que não tem preço de mercado por natureza,
não por falta) e **`MISTA`** — a classe com papel cotado E papel sem cotação, que
é exatamente o que um rótulo binário não consegue dizer.

**5. Duas séries de patrimônio, NUNCA uma linha que muda de base no meio.** O
degrau entre "quanto eu aportei" e "quanto vale" pareceria rendimento, e é para
impedir isso que o campo `basis` existe desde o primeiro ponto. O seletor troca a
SÉRIE INTEIRA; as duas bases são pedidas em consultas separadas a cada carga,
porque a contagem da outra é o que permite explicar a curta.

**A série a mercado NASCIA com um ponto ao lado de uma de custo com o histórico
inteiro, e isso era o estado CORRETO — até 30/08/2026.** A de custo se reconstrói do
ledger; a de mercado só era capturável, um fechamento por vez. **Isso mudou**: a API
passou a reconstruir a série a mercado do FECHAMENTO de cada mês, e a diferença de
tamanho deixou de ser estado correto para virar TRABALHO PENDENTE. A tela continua
mostrando os dois números — o que mudou é a frase e o que ela oferece: em vez de
"esperado, não erro", um botão que reconstrói a série a mercado. A série a mercado
VAZIA passou a oferecer reconstruir pelo mesmo motivo.

### O contrato mudou em 30/08/2026, e o que ele derrubou aqui

A API deixou de emitir TRÊS recusas que esta tela classificava. As três existiam
pela mesma premissa — a série a mercado só era capturável —, e caíram juntas quando
o preço de uma data passada passou a ser obtível:

| Recusa que sumiu                         | Por que sumiu                                                |
| ---------------------------------------- | ------------------------------------------------------------ |
| **409**, já capturado (é imutável)       | regravar virou reconstruir; responde 200 com `previousTotal` |
| **400**, mês antigo                      | mês antigo é reconstruído do fechamento dele                 |
| **400**, "não existe backfill de MARKET" | o backfill a mercado existe                                  |

**O perigo NÃO era o `kind` virar `unknown`.** Era o 409 continuar casando com "já
capturado" e a tela oferecer **descartar o ponto** para uma recusa que passou a
significar OUTRA coisa — evento corporativo faltando. Botão errado para o problema
errado é pior que botão nenhum, porque parece resolver.

**A recusa que existe hoje é uma só:**

| Recusa                                       | Saída oferecida                         |
| -------------------------------------------- | --------------------------------------- |
| **409**, evento corporativo não lançado      | lançar os eventos que a mensagem nomeia |
| **400**, mês ainda em ABERTO (só na captura) | trocar o mês                            |

A recusa do evento derruba a série INTEIRA, não o papel: cada ponto é a soma de todos
os papéis, então um papel defasado erraria todos os pontos. A mensagem da API nomeia
ticker, data e razão de cada evento — é o que torna a recusa acionável, e por isso a
tela mostra a frase inteira em vez de resumir.

**O ACOPLAMENTO POR TEXTO FOI DESFEITO, e é a lição desta rodada.** A classificação
casava `/backfill de MARKET/i` na mensagem, e este arquivo já registrava o risco nas
duas pontas. O risco se realizou: a frase sumiu da API. **A classificação agora é por
STATUS** (409 / 400), que é contrato, e não por redação. O 400 só vira "mês em aberto"
no caminho da CAPTURA — o backfill não manda mês nenhum, e chamar o 400 dele de "mês em
aberto" ofereceria trocar um mês que ninguém escolheu.

### Procedência do preço, e os papéis sem preço

**`priceSource` por ponto** (`HISTORICAL_SERIES` | `CAPTURE` | `null` em COST). A série
pode MISTURAR os dois: um ponto capturado em 14/09 com a quantidade de 31/07 desenha
igual a um reconstruído do fechamento de julho, e a curva não tem como mostrar a
diferença. A tela declara quantos pontos são CAPTURE e marca a linha deles — só a
exceção, porque rotular todo ponto reconstruído repetiria o normal em cinquenta linhas.

**`historyGaps` tem tela**, e é o caso de "uma posição a custo dentro de um total a
mercado" que não pode ficar implícito: a posição está DENTRO da soma, entrando pelo
custo. A `note` vem pronta da API e é renderizada como veio, uma por papel — as razões
não são intercambiáveis (`NOT_LISTED_YET` não pede providência nenhuma;
`UNKNOWN_TICKER` pede conferir o ticker; `PROVIDER_UNAVAILABLE` pede tentar de novo), e
resumi-las numa frase só apagaria justamente a diferença que decide o que fazer.

**Regravar não é silencioso**: quando a API responde `recalculated` com `previousTotal`,
a tela diz que o ponto já existia, quanto valia e quanto vale. Em MARKET a causa costuma
ser boa (o ponto era captura e virou fechamento) — o defeito seria o número mudar sem
ninguém dizer.

**O `consequence` do DELETE mudou de "perda definitiva" para dependência do provedor**,
e a tela continua mostrando a frase da API sem reescrever. O que mudou é o docblock
daqui, que afirmava a perda. **E o botão de descartar saiu do alerta de recusa**: ele era
a saída do 409 antigo, e com aquele 409 extinto ficaria inalcançável — virou controle
fixo ao lado de "Gravar este mês", porque descartar continua servindo para tirar da série
um ponto sabidamente errado.

### O ganho do mês na tela (30/08/2026)

`monthlyGain` chega em cada ponto a mercado com `G = V_fim − V_início − F`, e o desenho
pesa onde o número NÃO existe.

- **A coluna só existe a MERCADO.** Numa série a custo a variação É o aporte, e uma coluna
  vazia em toda linha seria pior que a ausência dela: campo vazio parece defeito, e quem lê
  fica procurando o número que nunca vem. A API nem manda o campo lá.
- **TRÊS estados na célula, e os três são distintos.** Valor (com o fluxo do mês ao lado —
  é ele que impede ler "subiu 1.500" como rendimento); **ausência**, no primeiro ponto da
  série, em texto apagado e sem marca nenhuma; e **recusa**, com a frase da API por extenso
  na célula, marcada por uma barra à esquerda.
- **Ausência e recusa NÃO se parecem, de propósito.** O primeiro ponto não tem mês anterior
  por definição — não é problema e não tem conserto. Tratá-lo como recusa poria uma marca
  de atenção sobre o estado normal de toda série que começa. O que separa os dois é
  `previousMonth`: nulo é ausência, preenchido é recusa.
- **CÉLULA VAZIA COM A RAZÃO À MÃO, nunca traço mudo.** Sem a frase, a coluna teria buracos
  que parecem falha de carregamento; com o motivo em `title`, estaria escondido — o que só
  aparece no hover está escondido, que é a mesma razão de o `doesNotAnswer` não virar
  tooltip.
- **Ganho negativo é RESULTADO, não erro**: `app-signed-value` com cor semântica de
  negativo, sinal e a palavra ("perda") carregando o significado onde a cor não chega.
  Nada de tratamento de alerta.
- **O vazamento do provento aparece com TODOS os meses calculados**, não só quando houve
  recusa — um aviso que só surge na falha faria o número parecer limpo justamente quando
  ele é usado.

**Duas coisas que só a validação em tela pegou**, e as duas são a mesma regra do item da
coluna vazia:

1. **O bloco "O que o ganho não vê" repetia o parágrafo do provento duas vezes.** As frases
   da API são a mesma sentença mais as cláusulas daquele mês, e deduplicar por string exata
   não deduplica SENTIDO. Agora, quando a mais curta é prefixo de todas, só ela aparece — a
   cláusula que sobra é do mês e já está na linha dele, na coluna Valorização. Quando não
   há prefixo comum, todas aparecem: o que não pode acontecer é a frase de um ponto valer
   por todos.
2. **A coluna "Preço" ficava vazia na série inteira**, porque ela só marca a exceção
   (`CAPTURE`) e o caso normal é tudo reconstruído. Some quando não há o que marcar — o
   mesmo argumento do item 1, que eu tinha aplicado à coluna de ganho e não a essa.

### Dois testes que passavam pelo motivo errado

Achados por mutação nesta rodada, e vale a lição porque a forma se repete:

- `expect(text).toContain('sem cotação')` passava **com a marca removida da
  linha**, porque a frase também aparece no aviso do rodapé.
- `expect(text).toContain('a mercado')` passava **com o carimbo fixo em "a
  custo"**, porque "a mercado" também aparece na legenda das classes.

Os dois foram reescritos para bater no ELEMENTO (`td.market`, `.ui-stamp.label`).
**Asserção sobre o texto da página inteira casa com qualquer lugar** — e quando o
mesmo termo aparece em dois lugares, o teste deixa de provar o que diz provar.

## O ganho do mês, colado no patrimônio total (02/09/2026)

`GET /dashboard/summary` passou a devolver `monthlyGain`, e o bloco do patrimônio total —
que já fazia essa chamada — passou a mostrá-lo. **Nenhuma chamada nova.**

⚠️ **NÃO derivar isto da série.** O mesmo número aparece no gráfico de patrimônio, mês a
mês; puxá-lo do último ponto por conta própria criaria uma segunda fonte de verdade, e a
regra de "qual é o último" passaria a existir em dois lugares — enquanto as quatro recusas
continuariam vivendo só do lado da API.

**Fica em INVESTIMENTOS, não na Início.** É aqui que o patrimônio total mora, e o ganho
qualifica ESSE número; sozinho numa tela de caixa ele não teria o que qualificar. Vem colado
no total e ANTES da composição — depois dela viraria rodapé de um bloco que fala de outra
coisa.

**O MÊS aparece sempre, junto do valor.** A série a mercado é reconstruída sob demanda,
então o último ponto pode não ser o mês passado: quem não reconstrói há três meses tem o
último ponto três meses atrás. "Ganho do mês" sem dizer qual seria o número certo com a
frase errada.

### ⚠️ Os QUATRO estados, e os dois do meio são os que se erram

`gainStateOf` (em `shared/format/gain-state.ts`) classifica em `value`,
`value-sem-taxa`, `absent` e `refused`. **`absent` e `refused` têm os dois
`value: null`** — o que os separa é `previousMonth`.

- **`absent`** é "não há mês anterior": estado NORMAL de toda série que começa, sem conserto
  possível. **Não aparece na tela.** Uma linha dizendo isso seria ruído permanente para quem
  acabou de montar a carteira.
- **`refused`** é troca de base ou mês faltando: tem causa, tem frase e quase sempre tem
  saída. **Aparece, com o `refusedBecause` da API renderizado como veio** — um traço mudo
  faria a pessoa procurar um defeito que não existe.
- **`value-sem-taxa`** (09/09/2026) é ganho em reais VERDADEIRO com a
  rentabilidade não apurável. **Não é falha do mês**, e mandá-lo para `refused`
  poria marca de atenção sobre uma linha que TEM número — além de mostrar um
  `refusedBecause` que ali é nulo. A tela desenha o valor, o fluxo e a ressalva
  normalmente; o que muda é que o lugar da taxa passa a explicar por que ela não
  saiu, em texto apagado e sem filete.

**As duas frases nunca aparecem juntas, e isso é contrato:** quando o GANHO é
recusado a API deixa `percentRefusedBecause` NULO, porque quem explica ali é
`refusedBecause`. Uma tela que lesse os dois campos sem essa regra diria a mesma
coisa duas vezes. Há teste que conta as ocorrências no texto renderizado.

A regra foi EXTRAÍDA do `patrimony-series.component` quando a Início passou a receber o
mesmo bloco: duas classificações do mesmo dado divergiriam na primeira mudança, e a que fica
errada é sempre a que ninguém está olhando.

#### ⚠️ O DISCRIMINADOR É `percent`, e a escolha foi MEDIDA, não arbitrária

Sob o contrato, `percent === null` e `percentRefusedBecause !== null` concordam
sempre — taxa nula vem com a razão escrita. A pergunta é o que acontece se
divergirem, e as duas degradações **não são simétricas**:

| discriminador                    | se divergir, a tela                                             |
| -------------------------------- | --------------------------------------------------------------- |
| **`percent === null`** (o usado) | cai em `value-sem-taxa` e **falta a frase** da razão            |
| `percentRefusedBecause !== null` | cai em `value` e escreve **"Rentabilidade: %"** — frase partida |

Falta de frase é um buraco; frase partida é a tela afirmando um número que não
existe, e é o defeito que a varredura de decimal cru existe para impedir. Por
isso a razão é RENDERIZADA quando está lá e não DECIDE nada. Está comentado no
`gain-state.ts`, e há teste para o caso de contrato violado (taxa nula sem razão
escrita) — sem ele, trocar o discriminador não derrubaria nada.

### A CARTEIRA CONTRA O CDI (09/09/2026)

`monthlyGain.gain.benchmark`, no card do patrimônio total e na tabela da série.
`percentOfIndex` é a rentabilidade do mês sobre o rendimento do CDI no mesmo mês, e
`indexPercent` — o denominador — **sai junto sempre**: "137% do CDI" sozinho é um número
que ninguém consegue conferir.

⚠️ **`benchmark` é `null` INTEIRO quando a rentabilidade não saiu**, e do lado da API isso
é por CONSTRUÇÃO (o cálculo só roda no fim do caminho feliz da taxa). É o que impede a tela
de empilhar três explicações — recusa do ganho, da taxa e do benchmark — dizendo a mesma
coisa. A tela não precisa de `@if` defensivo: o campo simplesmente não vem.

⚠️ **O RECORTE (`scopeLabel`) É TEXTO DA API e é renderizado como veio.** A tela escreve
só a preposição ("Sobre {{ scopeLabel }}."). Se escrevesse "sobre a carteira toda", ela
continuaria afirmando o recorte antigo no dia em que a API o estreitasse — e **o defeito
seria MUDO**, porque o número segue renderizando igual. Quinta ocorrência da regra do
`answers`; o mutante que fixa a frase derruba 1.

⚠️ **Passar de 100% e ficar NEGATIVO são estados normais** — bater o CDI e perder num mês
em que o CDI rendeu. Nada é travado, nada é alerta, e o número **não tem cor semântica**:
`--positive`/`--negative` marcam um valor positivo ou negativo, e uma RAZÃO não é nem um
nem outro. Pintá-la de verde faria a tela emitir um veredito que o `doesNotAnswer` ao lado
passa o parágrafo inteiro qualificando — mesma recusa da nota de evento corporativo.

#### ⚠️ A RESSALVA SÓ VIAJA COM UM NÚMERO — achado MEDINDO A TELA, com a suíte verde

No mês recusado pela fatia dominante de renda fixa, a recusa e a ressalva nomeavam o MESMO
fato com os MESMOS dois valores, três linhas uma da outra:

> recusa: _"R$ 9.500,00 dos R$ 12.500,00 **deste mês estão em renda fixa**, que é a maior
> parte do que seria comparado…"_
> ressalva: _"R$ 9.500,00 dos R$ 12.500,00 **comparados estão em renda fixa**, e a parte
> indexada ao CDI tende a reportar a própria taxa contratada…"_

É a classe que a API já resolve entre `refusedBecause` e `percentRefusedBecause`, um nível
abaixo — só que aqui **os dois textos estão certos**, e o que não pode é os dois aparecerem
juntos. Por isso quem decide é a TELA e não a API: `benchmarkCaveat()` devolve vazio sem
número, e o resumo da nota recolhível deixa de prometer a comparação. Ressalva sem número é
ressalva sobre nada. **Nenhum teste pegou** — a suíte seguiu verde com o defeito na tela; o
teste foi escrito depois, e o mutante que devolve a ressalva derruba 2.

#### Onde a ressalva fica, e por que os dois lugares divergem

- **No card do patrimônio total**, colada de verdade: parágrafo PRÓPRIO dentro da mesma
  nota recolhível, ao lado do parágrafo do ganho. Fundidos, não daria para saber qual
  ressalva é sobre qual número — e **numa razão o viés do provento é PIOR que num valor
  absoluto, e é ENVIESADO: o CDI não tem data-ex e a carteira tem**, então o erro anda todo
  para um lado só e a carteira de dividendos reporta sistematicamente menos do que rendeu.
- **Na tabela da série, NÃO desce para a linha, e isso é declarado.** As razões são quase
  sempre as MESMAS em todos os meses (a renda fixa domina a carteira, ou o Banco Central não
  respondeu) e a frase da API tem umas trezentas letras: repetida em cinquenta linhas ela
  vira o defeito que `gainCaveats` já corrigiu aqui uma vez. A célula mostra só o número; o
  bloco `.bench-caveats`, colado à tabela, explica — e ele **muda de título quando número
  nenhum saiu** ("Por que não há comparação com o CDI"), senão a coluna teria um buraco que
  parece defeito de carregamento.

⚠️ **A REGRA DE DEDUPLICAÇÃO VIROU `shared/format/api-notes.ts`.** As recusas do benchmark
têm exatamente a forma que o `doesNotAnswer` já tinha — uma sentença comum mais uma cláusula
por mês —, e deduplicar por string exata NÃO deduplica SENTIDO. Uma segunda implementação
divergiria na primeira mudança; o mutante que troca por `Set` puro derruba 1.

⚠️ **`.gain-caveats` e `.bench-caveats` são blocos distintos com a MESMA forma, e o estilo
mora em `.caveats`.** Estilizar por `.gain-caveats` e pendurar a segunda classe nele fez
`.gain-caveats li` casar os DOIS, e dois testes de contagem caíram na hora — é o defeito do
`.row` homônimo que a guarda de vocabulário já cobrou uma vez.

#### ⚠️ A PROSA DA API COM DINHEIRO DENTRO NÃO TINHA IDIOMA DE FIGURA — e já estava em produção

`figure-guard` acusou `R$ 2.020,00` dentro do parágrafo da ressalva. **O caso não é novo:**
a nota do GANHO também traz dinheiro (_"somando R$ 180,00"_), e a guarda nunca a viu porque
o fixture não mandava valor nenhum na frase. Foi trocar o texto pelo REAL, medido contra a
API, e o achado apareceu na hora — a sétima ocorrência de "a guarda só vê o que o fixture
desenha".

O conserto é `ui-figure-inline` **no parágrafo inteiro**, que é a regra da casa ("dinheiro
dentro de frase recebe a face"): envolver cada número num span exigiria a tela reinterpretar
o texto da API, que é o que a regra do `answers` proíbe. É seguro por construção — o subset
da Plex **não tem letra**, então só os dígitos mudam de face —, e o mixin puro não mexe em
peso nem em corpo, então a prosa não salta.

#### O que a passada mediu (Chrome headless, 1680px e iframe de 390px)

Contra a API REAL rodando sobre Postgres 16 em container, com o CDI vindo do Banco Central.

| medição                           | escuro | claro  |
| --------------------------------- | ------ | ------ |
| contraste do "% do CDI"           | 6,17:1 | 9,39:1 |
| contraste do recorte              | 4,66:1 | 5,83:1 |
| prosa acima do teto (`varredura`) | 0      | 0      |
| rolagem horizontal                | 0      | 0      |

Face do número em Plex nos dois lugares. No estreito (390px): a linha do benchmark em 23px,
o recorte inteiro sem quebrar, zero rolagem e nada mais largo que a viewport.

✅ **DÍVIDA FECHADA: o `percentRefusedBecause` foi medido vindo da API real** — o que a
rodada anterior declarou em aberto. Por HTTP, contra Postgres: _"O dinheiro ficou investido
só cerca de 0% do mês, e uma taxa apurada sobre tão pouco tempo não é comparável com a de
um mês inteiro — o mesmo ganho em reais viraria uma porcentagem muito maior. O ganho em
reais continua valendo."_ 215 caracteres, sem citar rota, sem mês em ISO cru; o slot de
70ch a quebra em três linhas e não estoura nada. **E `benchmark` veio `null` junto**,
confirmando a nulagem por construção contra banco real.

### A ressalva do provento sai COM o ganho, não no lugar dele

Provento não é modelado como saída de caixa: na data-ex o preço cai, a posição não muda e o
ganho sai menor exatamente pelo valor do dividendo. No Brasil isso é quase toda carteira, e
o silêncio faria a carteira de dividendos parecer a que menos rende. Por isso o
`doesNotAnswer` acompanha o número calculado, e não só as recusas.

### ⚠️ A PORCENTAGEM ENTROU EM 09/09/2026 — a recusa foi REVOGADA, e pela mesma régua

A nota antiga dizia "SEM porcentagem, e isso é decisão". Ela existia porque a
razão entre início e fim seria o FRONT fazendo cálculo financeiro, que é regra
do projeto. **A API passou a apurá-la** (`monthlyGain.gain.percent`, escala 2,
nullable, com `percentRefusedBecause` ao lado), então a tela RENDERIZA a taxa
dela — a mesma regra do `answers`: quando a API sabe a resposta, o front não
recalcula. O teste pelo negativo virou teste do contrário, e as duas telas
mostram a taxa.

**O argumento do viés NÃO foi revogado — ele virou o DESENHO.** Numa razão o
vazamento do provento é pior que no valor absoluto: "R$ 927,90" se compara com
os dividendos que a pessoa viu cair na conta e dá para descontar de cabeça;
"0,92%" não se compara com nada, parece exato, e o dividendo some dentro dele
sem deixar rastro. Por isso:

- no card do patrimônio total a ressalva do `doesNotAnswer` fica **colada na
  porcentagem** (elemento irmão, mesmo corpo de cartão — há teste sobre o
  `nextElementSibling`), e o resumo dela NOMEIA a taxa quando a taxa está na
  tela ("O que este ganho **e esta taxa** não incluem") e deixa de nomear quando
  não está;
- na tabela da série a ressalva **não desce para dentro de cada linha, e isso é
  declarado**: são até cinquenta linhas, e a mesma sentença repetida em todas é
  o defeito que `gainCaveats` já corrigiu aqui uma vez. O bloco fica colado à
  TABELA, que é o objeto que carrega a coluna, e o carimbo dele passa a nomear a
  taxa.

⚠️ **A taxa vai pelo `| decimal`, escala 2, com o `%` na FRASE** — o valor vem
em pontos percentuais, então `style: 'percent'` do Intl mostraria 92%. E a
varredura de decimal cru **não pegava isto**: o radical era `percentage`, que
com a âncora `$` não casa `percent`. Radical acrescentado, com controle próprio
no autoteste. Achado ao escrever a feature, não por medição — a guarda teria
deixado passar.

⚠️ **A variação por POSIÇÃO continua recusada**, e a revogação acima não a
alcança: ver "RECUSADA POR EXTENSÃO". O que a API apura é a rentabilidade do
MÊS sobre o patrimônio; por linha continua não havendo número, e inventá-lo seria
o front calculando.

⚠️ **A separação entre a palavra do ganho e a taxa é CSS, e nenhum DOM de teste a
vê.** Medido em 09/09/2026: a célula saía `+ R$ 163,46 ganho0,92%`. O Angular
compila com `preserveWhitespaces: false` e come o espaço entre o
`<app-signed-value />` e o span seguinte; o `· fluxo` ao lado escapa porque o
espaço dele mora DENTRO do span. É o mesmo defeito de `"Ver o cartãoVer faturas"`,
e o conserto é o mesmo — espaçamento em SCSS (4px medidos), com teste que lê o
SCSS. Pôr um `·` faria a taxa ler como um terceiro item da lista em vez de
qualificar o ganho.

## Importação da B3 e série de patrimônio

**A importação vive em `/investimentos/importar`**, página inteira fora das
abas — mesmo padrão da porta única (`/novo`). Não é aba porque aba sugere
lugar de visita, e não é Ajustes porque não é cadastro.

O fluxo tem três etapas, e **a do meio é a razão da tela**: o preview não
grava nada e mostra a **conferência de posição** — quantidade e preço médio
resultantes por ativo, para comparar com o extrato da corretora ANTES de
confirmar. Divergência ali é o sinal de que falta um evento corporativo, que
o CSV da B3 não lista.

Regras que a tela precisa manter:

- **A taxa por negócio é RATEIO.** A B3 não informa taxa por negócio — ela só
  existe no total da nota, por pregão e corretora. O sistema rateia
  proporcionalmente ao valor financeiro, e a tela diz que o número exibido é
  rateio, não o valor real daquela operação.
- **Dois avisos ficam visíveis, nunca no rodapé**: eventos corporativos não
  são importados (sem eles o preço médio fica errado com aparência de certo) e
  negócios sem taxa nascem com preço médio abaixo do real.
- **`acknowledgedWarnings` é obrigatório na confirmação** — a API recusa sem
  ele. O checkbox não é formalidade: é o que a API exige.
- **O 400 de detecção de colunas não é beco.** A resposta traz `headers` e
  `missingFields`, e a tela abre o remapeamento em vez de mostrar erro.
- **Limites**: 2 MB (413) e 10.000 linhas (400). O tamanho é checado ANTES do
  upload — subir 2 MB para receber 413 é gastar a espera de quem já está num
  arquivo grande. Acima de 500 negócios a resposta vem truncada, com contagem.
- **Importar não movimenta caixa** (a API recusa `cashAccountId`): o saldo
  inicial da conta já embute o efeito das compras passadas.
- **Desfazer o lote** remove todas as operações dele de uma vez.

**A DECISÃO DE CORRETORA É A MAIS CARA DA TELA**, e por isso é a única que
bloqueia a confirmação. Preço médio é por corretora, e o bloqueio de venda
acima da custódia também: uma corretora duplicada parte a posição em duas
pernas, cada uma com preço médio plausível e errado, e a trava dispara no
lugar errado. `PATCH /operations/:id` existe, mas **não troca a corretora**
(recusa com 400 e a razão), então continua **não havendo conserto pelo app
depois de confirmar** — só excluir e registrar de novo.

- Cada instituição do arquivo aparece com o desfecho: usar uma corretora
  existente ou criar nova. A sugestão por similaridade é **sugestão** — nunca
  é aplicada sozinha, e criar nova é escolha explícita, não o caminho de menor
  resistência.
- **A chave de `custodianIds` é a grafia EXATA do arquivo**, e a API compara
  por igualdade sensível a maiúsculas — medido: `"xp investimentos cctvm s/a"`
  em minúsculas não aplica o mapeamento, e o import cria a duplicata em
  silêncio. Nada no caminho pode aparar, normalizar ou reescrever essa string.
  Normalização existe só dentro de `shared/format/name-similarity.ts`, para
  COMPARAR, e a string normalizada não sai de lá. Há teste pelo negativo.
- **UUID inexistente responde 404** nomeando a instituição (corretora apagada
  ou arquivada entre conferir e confirmar). A tela devolve só aquela decisão e
  mantém o resto do mapeamento — refazer tudo por causa de uma é o que faz
  alguém escolher "criar nova" para se livrar do formulário.

**`newCustodians` é completo mesmo com `trades` truncado** — ele é calculado
sobre todas as instituições do arquivo, não sobre a amostra de 500. É isso que
sustenta a tela ser segura em arquivo grande: o caso perigoso (criar corretora
duplicada) sempre aparece inteiro. O que pode não aparecer é a instituição que
já casa por nome, e essa é a inofensiva, porque não cria nada. Medido em
20/08/2026.

**DÍVIDA DECLARADA — os limites nunca foram medidos.** O tratamento de
**10.000 linhas** (400) e da **resposta truncada acima de 500 negócios** foi
escrito a partir do contrato, e nunca exercitado contra a produção: os
arquivos de validação sempre tiveram poucas linhas. O limite de 2 MB (413) e o
corte antes do upload também não foram testados com arquivo real desse
tamanho. Se algum desses caminhos estiver errado, o defeito aparece justamente
em quem importa histórico longo — que é o caso de uso da feature.

**A série de patrimônio** é um bloco em Investimentos, acima da projeção — de
onde o patrimônio veio antes de para onde vai.

- **O rótulo é dado, não decoração.** A API manda `answers` e `doesNotAnswer`
  em cada ponto, e a tela exibe os dois: a custo, o número responde "quanto
  aportei" e NÃO responde "quanto rendeu". Toda série carrega `basis`, e as
  DUAS existem de verdade desde que a série a mercado passou a ser
  reconstruível (30/08/2026).
- **`staleMonthsWarning` precisa aparecer.** Quando um mês é recalculado, os
  seguintes ficam obsoletos — operação retroativa entra na base de custo de
  todos eles. Sem o aviso, o gráfico desenha um ponto que mente; a tela mostra
  e oferece o backfill.
- **O botão de backfill existe porque não há cron**: sem disparo mensal,
  alguém precisa mandar reconstruir. É idempotente, e **manda a base que está
  na tela** — até 30/08/2026 mandava sempre COST, porque MARKET era recusado,
  e reconstruía a outra série sem dizer. COST recalcula do ledger; MARKET
  reconstrói do fechamento de cada mês, buscado no provedor de preço.
- **A divergência contra a Início é dita, não escondida**: a série é a custo, e
  o total da Início soma posições a custo com renda fixa a valor de hoje — base
  mista. Nenhum dos dois está errado.

## Renda fixa indexada ao CDI

Uma aplicação pode ter a taxa contratada de duas formas, e **as duas coexistem
em definitivo** — `RESOLVED` não é legado a ser migrado.

- **`RESOLVED`**: a taxa efetiva anualizada vem pronta em `contractedRate`
  (`"13.65"` = 13,65% a.a.). É o default quando `rateMode` vem AUSENTE — a API
  nasceu assim para não quebrar rota existente —, e é o único modo possível de
  papel PREFIXADO, que não tem indexador a resolver.
- **`INDEXED`**: o contrato é um PERCENTUAL do indexador
  (`indexPercentage: "115"`), `contractedRate` fica `null`, e o rendimento sai
  do produtório da série real do Banco Central, dia útil a dia útil.

**IPCA em INDEXED é recusado com 400** (defasagem de publicação e pro-rata
próprios). Quem sabe o indexador é o front, então a tela não deixa o caminho
ser alcançado e esse 400 não chega ao usuário — mesma disciplina da rota de
compra no cartão.

**115 É O MESMO TEXTO NOS DOIS CAMPOS, COM SIGNIFICADOS MIL VEZES DISTANTES**,
e o erro já aconteceu de verdade aqui: 115 digitado num campo que esperava taxa
efetiva virou 115% ao ano. A defesa NÃO é um aviso pedindo cuidado — um campo
que aceita os dois significados continua aceitando o errado. São três camadas
estruturais, no `application-form.component.ts`:

1. **A escolha do modo não tem default.** Nenhum campo de taxa existe antes de
   a pessoa dizer COMO contratou. Modo pré-selecionado devolveria o campo
   ambíguo de antes com rótulo novo, e quem não lê o rótulo digita no que
   estiver aberto. Atravessar a fronteira do indexador (ir para IPCA e voltar)
   REFAZ a escolha, em vez de deixar um modo escolhido por tabela.
2. **Um campo por vez, e o outro DESABILITADO** — não `[hidden]`: controle
   desabilitado sai da validação e do `value`. Trocar de modo LIMPA o campo que
   sai, inclusive na VOLTA: reencontrar 13,65 num campo de "% do CDI" é
   exatamente o erro que a tela existe para impedir. O payload é montado POR
   MODO e o tipo é união discriminada, então os dois campos juntos nem se
   escrevem.
3. **O eco por extenso, embaixo do campo, na hora da digitação** ("Você
   contratou 115% do CDI"). É onde o erro fica visível antes de salvar — e ele
   passa por `toApiDecimal` antes de `formatRate`, senão `Number("13,65")` é
   `NaN` e o eco sai sem o `%`, virando "13,65 ao ano".

**`contractedRate` PODE VIR NULL NA LISTAGEM**, e a tela não pode assumir que
sempre há taxa efetiva. Quem escreve a frase é `rateLabel`, que consulta o MODO
ANTES do valor: papel indexado se escreve **"115% do CDI"** e NUNCA como
percentual ao ano — a taxa efetiva de um indexado só existe em relação a um
período. Papel resolvido leva o "a.a." explícito; sem ele os dois números
voltam a ser indistinguíveis na tela.

**A cobertura da série viaja com o dado**, na mesma regra do `answers`: a taxa
de ontem costuma sair só amanhã, a API NUNCA extrapola, e `coverage` diz até
onde o rendimento foi de fato apurado. As duas rotas divergem de propósito, e a
tela segue a divergência:

- **`simulate-redemption` aceita cobertura parcial** e ganhou `businessDays` e
  `coverage` (ambos `null` em RESOLVED — um `0` ali diria "nenhum dia útil",
  que é outra coisa). Com `coverage.complete` falso, o valor é REAL e é
  PARCIAL, e a `note` da API aparece colada nele, na listagem e na simulação.
  Enquanto isso vale, **o botão de registrar resgate nem é oferecido**: a API
  recusaria, e botão que existe só para ser recusado é pior que a explicação.
- **`redeem` responde 409** com cobertura incompleta, porque grava valores
  FINAIS. Ele continua tratado mesmo com o botão escondido — a ponta da série
  pode virar entre simular e confirmar. Lê-se como "aguarde ou simule de novo",
  com a frase da API inteira (é ela que nomeia as datas) e dizendo que **nada
  foi alterado**.
- **503** é outra coisa: a fonte fora do ar. O rendimento não é zero, é
  desconhecido.
- **Nenhum dos dois é vermelho.** São estados temporários do mundo, não erro de
  quem clicou. Cuidado com a classe `.warning` LOCAL do `redemption.component`:
  ela é o vermelho do resgate irreversível e sobrescreve o âmbar global do
  `ui-alert warning`. Os blocos de cobertura usam `.is-coverage`, e há teste
  que exige isso.
- **`dashboard/summary` ganhou `fixedIncomeCoverageWarning`**, `null` na
  maioria dos casos. Quando vem, o `totalPatrimony` está apurado só até onde a
  série alcança — continua sendo número real, nunca zero e nunca estimado — e o
  aviso aparece colado nele na Início.

**NÃO EXISTE `PATCH` DE APLICAÇÃO**: corrigir um `indexPercentage` errado é
excluir e recadastrar. A tela diz isso nos dois lugares onde alguém procura
editar — acima da lista de ativas, onde o botão estaria, e no formulário, antes
de salvar (conferir agora é mais barato que descobrir depois).

**O AVISO DA INÍCIO FOI EXERCITADO — dívida fechada em 29/08/2026.** O
`fixedIncomeCoverageWarning` voltou NÃO-NULO na produção, com a série do CDI
publicada até 27/08 e a consulta em 29/08: _"1 aplicação(ões) indexada(s) ao CDI
não pôde(ram) ser apurada(s) até 2026-08-29: a série está publicada até
2026-08-27. O valor mostrado é o apurado até onde a série alcança — nada foi
estimado, e ele tende a subir quando as taxas restantes saírem."_ O total da
Início (R$ 5.146,24) é real e parcial, como o contrato prevê. O caminho PARCIAL da simulação e do resgate, esse sim, foi
medido na produção: um CDB de R$ 10.000,00 a 115% do CDI desde 05/01/2026 valia
R$ 11.046,22 (161 dias úteis), e pedir resgate em 31/08 devolveu cobertura
incompleta com a nota nomeando 2026-08-25.

## Fiscal — o selo do mês e o relatório anual

### O SELO DE SITUAÇÃO DO MÊS USA SÓ O QUE A API AGREGA POR MÊS

O protótipo desenha quatro rótulos por mês na lista anual — isento, tributado,
prejuízo e sem apuração. Os quatro **são deriváveis sem o front decidir regra
fiscal nenhuma**: `isExempt` é veredito da API, "prejuízo" é o sinal de
`grossResult`, "tributado" é `taxDue` acima de zero. Nada disso reimplementa
alíquota ou limite.

⚠️ **O problema não é derivar, é AGREGAR.** Esses três campos são POR APURAÇÃO
— swing, day trade e cripto —, e um mês tem até três delas, que não se
compensam entre si. Um mês com swing isento, day trade no prejuízo e cripto
tributado tem os TRÊS rótulos ao mesmo tempo, e um selo só teria que escolher
um: aí sim o front decide, e decide justamente o que a apuração mantém
separado.

Por isso `situacaoDoMes` usa exclusivamente campos do `MonthlyTaxReport`, que a
API já agrega por mês: `sem apuração` (nenhum movimento), `a pagar`
(`totalTaxDueViaDarf` > 0), `retido na fonte` (nada devido, houve retenção) e
`sem imposto`. "Isento" e "prejuízo" ficam para a tela do MÊS, que mostra um
bloco por eixo — e é para lá que o link da linha leva. Há teste com mês misto.

O selo não tem cor semântica: "a pagar" não é erro, é o resultado normal de um
mês com lucro, e pintá-lo de vermelho trataria imposto devido como defeito. Só
ele tem contorno; os outros três são estados de repouso, em texto apagado —
selo em toda linha deixa de ser selo.

⚠️ **A BARRA DE "62% DO LIMITE ISENTO" NÃO EXISTE, E NÃO PODE PASSAR A
EXISTIR.** Ela é o front reimplementando a regra fiscal: o limite não vem da
API, e `utils/tax-notes.ts` registra que a tela nunca compara `totalSold` com
limite nenhum. No dia em que a Receita mudar o valor, a tela seguiria afirmando
o antigo — a mesma classe do acoplamento por texto que já se realizou aqui. Se
o dado for desejável, ele vem da API.

### O RELATÓRIO ANUAL NÃO TINHA SPEC, e foi isso que deixou dois defeitos passarem

Ele era o único componente de tela sem nenhum teste. As guardas de `card-guard`
e `figure-guard` rodam DENTRO do helper de render de cada spec — sem spec, elas
não olhavam para cá e voltavam verdes. É a sexta ocorrência da mesma forma
registrada em "varredura que não foi testada": o verde queria dizer "não
procurei ali".

O que apareceu assim que o spec nasceu:

1. **A anual desenhava o próprio cartão** — `border-radius: 12px` à mão, mais
   borda e fundo — enquanto a mensal já usava `<app-card>`. Era literalmente o
   segundo cartão que o `card-guard` existe para impedir.
2. **O posto do número estava sobrescrito.** `.tile strong { font-size:
var(--text-2xl) }` punha o herói do ano em **28px**, enquanto "Você precisa
   pagar", o MESMO papel na tela do mês, sai no posto apurado a **36px**. Mesmo
   significado, dois corpos, por acidente de qual `.scss` foi escrito primeiro
   — exatamente o defeito que os postos existem para impedir. Medido depois da
   correção: 36px e 22px, em Plex, nos dois temas.

⚠️ **`lerScss` depende de `process.cwd()`**, então `figure-face.spec` e
`spacing-grid.spec` estouram com `ENOENT` se a suíte for rodada de dentro de
uma subpasta. Não é defeito de código e não foi consertado; fica anotado porque
o sintoma (duas suítes falhando ao carregar) não se parece com a causa.

## Ajustes

### AJUSTES — a contagem é fato, e "sem uso" não é

O card **Cadastros** traz Categorias, Corretoras e Ativos com a contagem de
cada um, como o protótipo. Ela sai de **signal já carregado** — as quatro
listas de raiz vivem em cache por causa do cold start —, com `ensureLoaded()`,
que é idempotente e carrega uma vez por sessão. Sem ele a contagem ficaria
vazia para quem cai direto em `/ajustes`, que é o caminho normal.

⚠️ **"3 sem uso" NÃO ENTROU: é ficção da mesma classe do "Aloca+ desde março de
2026", só menos óbvia.** O protótipo escreve "14 categorias · 3 sem uso", mas
nada em `Category`, `Asset` ou `Custodian` registra uso, e a API não devolve
contagem de lançamentos por categoria. O que existe é `archivedAt` — então a
linha diz quantas estão **arquivadas**, que é fato, e não quantas estão sem
uso, que seria palpite com cara de número. Há teste pelo negativo.

Corretora mostra os NOMES quando são três ou menos ("Clear, Rico"), como o
protótipo: com poucas, o nome diz mais que a contagem. Enquanto a lista não
carregou, a linha não escreve contagem nenhuma — "0 categorias" numa lista que
ainda vai chegar é falso.

Ajustes era uma das **44 telas de 54 sem guarda nenhuma** do levantamento de
01/09/2026. As três estão ligadas no helper de render do spec.

## Regras de produto que a UI precisa respeitar

- **Não existe alerta de concentração, e a ausência é deliberada.** Ele era calculado
  contra uma meta de alocação, e o rebalanceamento saiu. Uma regra sem alvo ("classe
  acima de X% do patrimônio") é possível, mas escolher o X é decisão de produto ainda
  não tomada — a nota está em `blocks/attention-block.component.ts`.
- **Custodiante é o único eixo de "onde está".** Não existe camada organizacional
  por cima da corretora — as carteiras (potes) saíram no segundo grupo do Bloco 1.
  Não reintroduza um rótulo que compita com ela: era exatamente a confusão que
  motivou a remoção.
- **Relatório fiscal é apoio, não declaração.** Deixe claro na tela que o cálculo é
  uma estimativa para conferência, não substitui a apuração oficial.

## A Início — a tese, os blocos e o que mora nela

### A PASSADA DE APROXIMAÇÃO DOS CINCO CARDS (04/09/2026)

Os cinco cards da Início foram comparados card a card com `design/export/` e
com as capturas de `design/telas/`. **Nenhuma rota, chamada de API, payload ou
regra de produto mudou.** O que mudou foi composição, e o que não pôde mudar
está nomeado abaixo.

#### O VOCABULÁRIO DE CARTÃO PASSOU A MORAR EM DOIS LUGARES SÓ

`shared/styles/_card-head.scss` (`cabeca`, `corpos`) e
`shared/styles/_rows.scss` (`linhas`). A cabeça — ladrilho, título, segunda
linha, divisa — estava COPIADA em `balance-block` e `month-block`, e a
aproximação a levaria para `invoice-block` como terceira cópia; a lista de
filete estava escrita à mão só no `balance-block`, e "Precisa da sua atenção"
seria a segunda. É a mesma história da `.subnav`, que esta base pagou em três.

`vocabulario.spec.ts` recusa `.row`/`.rows` e `.card-head`/`.card-body`
estilizados fora dos mixins, com autoteste. ⚠️ **A primeira versão ancorava o
seletor no início da linha e deixava passar o SELETOR DESCENDENTE**
(`.accounts .row {`), que é justamente como a regra volta a ser escrita dentro
do bloco que a usa — achado ao rodar o mutante, mesma forma que derrubou a
primeira versão da guarda do material.

⚠️ **Estes três cartões NÃO usam o cabeçalho do `<app-card>`, e o motivo é
estrutural**: no saldo a cabeça mora DENTRO do corpo lavado de âmbar (o
`<app-card>` a poria como irmã, e a lavagem não cobriria as duas); no mês e na
fatura o cartão é `flush`, e `.is-flush .ui-card-header` desenha um fio que o
protótipo não tem entre a cabeça e o primeiro corpo.

⚠️ **`.row` TINHA HOMÔNIMO**, em `redemption.component`: um `<div class="row">`
que era input e botão lado a lado dentro de um `ui-field`. Renomeado para
`.controls` — o mesmo nome dizendo duas coisas é o que a guarda existe para
impedir, e isentá-lo teria sido a isenção nominal que esta base já matou uma vez.

#### Os centavos do herói, e por que a regra não mora no `<app-money>`

`formatMoneyParts` ganhou uma quarta fatia (`cents`), e `<app-money>` a emite
em `span` próprio. **A partição é do componente; rebaixar é decisão do SLOT** —
só `.hero-figure` pinta os centavos em `--text-muted`.

⚠️ Num valor de 44px os centavos pesam o mesmo que os milhares e disputam a
leitura; numa COLUNA de tabela é o oposto — o que se compara linha a linha é a
vírgula alinhada. Rebaixar por padrão faria a face do número depender do LUGAR,
que é o defeito que os três postos existem para tirar. Há teste pelo negativo
sobre isso, e outro exigindo que o SEPARADOR viaje com os centavos: ligar a
chave no primeiro dígito da fração deixaria a vírgula no corpo cheio.

#### "Para onde foi": o total subiu para a `sub`, e a barra virou segmentos

- **O total saiu do corpo e virou a segunda linha do cabeçalho** ("R$ 5.238,45
  em 7 categorias"). Este cartão existe para responder PARA ONDE; o quanto
  qualifica a decomposição e não é a tese dela. `<app-card>` ganhou `subFigure`
  para a linha declarar que carrega um valor — **opt-in**, senão "3 contas ·
  disponível agora" sairia em Plex e a face voltaria a ser do lugar. Quem
  exigiu a entrada existir foi a `figure-guard`.
  No ramo `!closes()` o total CONTINUA no corpo, em `ui-figure`: ali ele é a
  única coisa que o cartão tem a dar, e sobe de posto por isso.
- ⚠️ **A PROPORÇÃO DOS SEGMENTOS É `flex-grow`, NÃO `width`.** Eles passaram a
  ser separados por um vão de 2px, e vão é largura: com `width: %` a soma das
  fatias mais os vãos passa de 100% e a última é cortada, sem nada denunciando
  — a barra deixaria de somar o total, que é o defeito que a cauda contada duas
  vezes já custou uma vez aqui. O teste daquela vez continua sendo o que
  garante isto, agora na unidade certa.
- ⚠️ **A PORCENTAGEM POR LINHA SAIU, e é decisão.** Com a legenda em duas
  colunas não há largura para nome, valor e porcentagem sem o nome truncar, e o
  que ela dizia já está desenhado: a largura do segmento É a proporção, na
  mesma ordem e com a mesma cor. Há teste pelo negativo.
- ⚠️ **O piso da legenda é 16rem, e foi MEDIDO.** Com os 10rem que a tradução
  direta do protótipo daria, ela abriu QUATRO colunas na coluna larga da Início
  (754px medidos) — quatro pares nome/valor de 163px lêem como tabela. O
  protótipo chega a duas porque o cartão dele tem ~430px.

#### "Precisa da sua atenção": filete no lugar da caixa

Os itens eram caixas com `border-left` colorido e fundo afundado — DUAS
geometrias de lista na mesma tela, com a das contas dois cartões acima. Hoje
são `.rows`, e **a linha inteira é o link**: o alvo de toque era o rótulo "Ver"
(21px medidos) e passou a ser a linha (76px no estreito).

- ⚠️ **O EIXO DO ITEM SOBREVIVEU COMO PONTO DE COR.** O filete morava na
  lateral de uma caixa que deixou de existir; a distinção entre imposto,
  orçamento e pendência não é do protótipo, é informação que este app
  acrescentou e continua verdadeira. Uma geometria a menos, a informação
  intacta.
- ⚠️ **SÓ O DARF TEM COLUNA DE VALOR, e isso NÃO é lacuna a preencher.** O
  número do orçamento seria o ESTOURO (`gasto − limite`), aritmética de
  dinheiro que este front não faz; o dos pendentes seria a soma dos
  lançamentos, agregado que a API não devolve. A coluna SOME na linha sem
  valor, em vez de mostrar traço — traço afirma que há um número e ele está
  faltando. Há teste pelo negativo, e o mutante que põe `spent` no orçamento
  o derruba.
- ⚠️ **O `.tick` do protótipo continua RECUSADO** — ver "Duas do protótipo que
  não entram".
- ⚠️ **A DESCRIÇÃO PRECISOU CRESCER (`flex: 1`), e só a tela pegou.** Quem
  empurrava a divisa para a borda era o `margin-left: auto` do `.val`; na linha
  SEM valor ela ficava a meio caminho. Nenhum teste de DOM viu — o jsdom não faz
  layout.

#### A fatura: reduzida ao card do protótipo

O cartão abria com um ladrilho ao lado de um `ui-stamp` — carimbo de NÚMERO
fazendo papel de título —, e era o único da Início sem `<h2>`. Hoje ele é
exatamente o do protótipo: **estado da fatura, conta, vencimento, valor, barra
e uma linha com a porcentagem e o limite.** Nada mais.

⚠️ **TRÊS COISAS SAÍRAM, e a decisão é de ARQUITETURA DE INFORMAÇÃO**: a dívida
total, a comparação dívida × fatura (`debtVsInvoice`) e a convenção
(`identifiedBy`). O que a torna barata é que **as três já viviam em
`/lancamentos/faturas`, com os testes delas** — o describe `dívida × fatura`
com os três casos, `o que a dívida não contou` com o teste pelo negativo, a
convenção renderizada como veio e a dívida em positivo. Nenhum teste precisou
ser movido, e a divisa do cabeçalho leva exatamente para lá.

⚠️ **A DÍVIDA SAIU INTEIRA, e não podia sair pela metade.** O par
fatura + dívida é o que evita "parece erro de conta"; o que FAZ parecer erro é
os dois números juntos SEM a explicação da diferença. Manter a dívida e cortar
só o `@switch` produziria exatamente esse estado. Há teste pelo negativo que
recusa a volta de qualquer uma das duas.

**A Início dá o INDICADOR; Faturas dá a conta.**

⚠️ **`.duas` MORREU COM O OBJETO DELE.** As duas colunas existiam porque número
e prosa na mesma pilha levaram o card a 527px; sem prosa não há segunda coluna,
e um grid de uma coluna só mente sobre o que faz. A medição de então continua
valendo como registro — foi ela que mostrou que o problema era composição, não
conteúdo. O que mudou é que desta vez o conteúdo mudou de TELA.

⚠️ **`"Fatura aberta"` DEIXOU DE SER PALAVRA DO TÍTULO e virou o ESTADO.** O
protótipo escreve isso porque a maquete dele tem uma fatura aberta; portada
literalmente, a palavra virou afirmação permanente e o card seguia dizendo
"aberta" depois do fechamento. `closed` vem no payload. Medido: com
`closed: true` o título é "Fatura fechada", e há teste.

⚠️ **A `app-limit-bar` trocou `dense` por `detail: 'full' | 'compact'`.** O
`dense` de antes tirava só a ressalva do piso e mantinha duas linhas de
números — três blocos de texto onde o protótipo tem um. `compact` é a barra
mais uma linha: **"89% do limite de R$ 2.800,00 usado"**. O que sai — o valor
comprometido, o que ainda cabe e a ressalva do piso — está declarado e continua
inteiro em Faturas, que usa `full`.

⚠️ **A PORCENTAGEM DO TEXTO É A CRUA (`usedPercentRaw`).** `usedPercent` vem
travado em 100 porque é LARGURA de barra; usá-lo na frase faria um cartão a
125% dizer "100% do limite usado" — o tamanho do estouro sumindo junto com a
barra que o travou. Há teste, e o mutante que troca um pelo outro o derruba.

**As duas ausências continuam ausências**, e por elas mesmas: sem limite
cadastrado a barra NÃO é desenhada (nem vazia, nem em zero — as duas leriam
como afirmação sobre um número que não existe), e com dois cartões também não
(um "limite total" somaria denominadores diferentes). Medido: sem limite o card
cai a 115px, com a cabeça e o valor.

**Altura medida:** 387px (rodada do `.duas`) → 211px → **161px**, e 169px no
estreito.

⚠️ **O CARD ENCOLHER DESEQUILIBROU AS COLUNAS, e a composição do protótipo é
o que reequilibrou.** Com a composição de 03/09 (saldo + fatura à esquerda), a
razão foi de 1,38 para **1,70** (489 × 829) — o card perdeu 226px em duas
rodadas e a coluna esquerda perdeu junto.

A saída foi adotar a composição do protótipo: **saldo + "Para onde foi" à
esquerda; mês + fatura + atenção à direita.** Medido depois: **628 × 628,
razão 1,00** — a melhor já registrada nesta tela.

| quando                                 | esquerda | direita | razão    |
| -------------------------------------- | -------- | ------- | -------- |
| 02/09, sem "Para onde foi"             | 567      | 457     | 1,24     |
| 03/09, com ele e com a barra de limite | 1286     | 432     | 2,98     |
| 03/09, "Para onde foi" para a direita  | 718      | 860     | 1,20     |
| 04/09, com a fatura reduzida           | 489      | 829     | 1,70     |
| **04/09, composição do protótipo**     | **628**  | **628** | **1,00** |

⚠️ **ISSO REVOGA A DECISÃO DE 03/09 de pôr "Para onde foi" à direita**, e a
revogação é pela mesma régua que a criou: aquela medição foi feita com um card
de fatura de 387px, e o argumento semântico dela — "o bloco do mês dá o total e
este DECOMPÕE a despesa dele" — continua verdadeiro, mas custava 1,70 contra
1,00. Os dois testes de ordem de DOM e de composição das colunas foram
ATUALIZADOS, não apagados: a estrutura segue guardada, agora na composição
nova.

#### O que a passada mediu

Massa servida por um servidor de fixtures local na porta da API — **nenhum
usuário órfão nesta rodada**. O preço é o mesmo já declarado em 04/09: o que
ela prova é forma, contraste e layout, não contrato.

| medição, 1680px                    | valor                |
| ---------------------------------- | -------------------- |
| razão entre as colunas             | **1,38** (601 × 829) |
| prosa acima de 78 caracteres/linha | **0**                |
| vão acima de 450px                 | **0**                |
| herói · fatura · dívida            | 44px · 22px · 17px   |
| rolagem horizontal                 | 0                    |

No estreito (iframe de 388px, que é o método confiável desta base): grid em uma
coluna, legenda em `1fr 1fr`, barra inferior 60px, linhas de atenção 76px,
divisas 44×44, botões do saldo 184×46 e 98×46 — o arranjo do protótipo, em que
a ação principal cresce e a secundária fica do tamanho do rótulo. Zero rolagem
horizontal e nada mais largo que a viewport. Os dois temas conferidos.

⚠️ **`month-block.component.spec` ESTAVA VERMELHO NO `HEAD`** — 6 testes. O
bloco `.notes` tinha sido comentado no template sem que o spec fosse tocado. A
prosa voltou como TERCEIRO `card-body` (é o idioma do protótipo, e a regra da
casa é a do card de fatura: quando a composição incomoda, ela muda — a prosa
com razão registrada não sai).

### A TESE DA INÍCIO É O SALDO, e o patrimônio NÃO é candidato

A Início é a única tela sem título visível, de propósito: as outras quatro
nomeiam um assunto, e aqui o assunto é um NÚMERO. O carimbo dele — "Em conta ·
saldo disponível" — é o rótulo, colado no valor. A saudação que ocupava a linha
saiu: custava 71px medidos até o primeiro dado (10,7% da primeira tela num
telefone) e era o único `<h1>` das cinco que não dizia do que a tela trata.

O `<h1>` sobrevive escondido, na CASCA e não no carimbo do bloco: o bloco tem
quatro estados e dois deles (carregando, erro) não têm carimbo — a página
ficaria sem título justamente enquanto carrega.

⚠️ **O PATRIMÔNIO NÃO INCLUI O CAIXA, e isso decidiu a tese.** Medido: criei
uma conta com R$ 8.000,00 e o `totalPatrimony` não se moveu — 5.146,24 antes e
depois. Ele responde "quanto vale o que eu investi", que é o que a própria API
escreve no `answers` dela, e NÃO "quanto eu tenho". No topo, ele omitiria o
dinheiro em conta. Some-se o tempo: `/accounts/summary` fecha em 787ms e
`/dashboard/summary` em 993ms — a tese não pode ser o bloco mais lento.

**O contra-argumento medido, e por que não venceu:** na conta sem conta de
caixa cadastrada, o bloco do saldo não tem número nenhum e o do patrimônio tem
R$ 5.146,24. Mas isso é PRIMEIRO USO, e o que a tese carrega ali é o chamado
para cadastrar a conta. Promover outro número para fugir do vazio seria
otimizar a tela para a fase de configuração e piorá-la para o resto do tempo.

**Ganho medido, e ele é menor do que o custo da saudação:** o primeiro número
subiu 26px (de y=151 para y=125 no desktop; 45px do topo do cartão no
telefone, contra 71px antes, 6,7% da tela contra 10,7%). Os outros 45px não
voltaram porque o saldo GANHOU cartão na rodada anterior — antes ele
renderizava sem acolchoamento nenhum, o que era o defeito, não a economia.

### A INÍCIO DIZ DE QUE O TOTAL É FEITO, e a prosa tem teto de linha

**A lista de contas entrou**, entre o total e a seção dos cartões: a frase acima
dela diz QUANTAS contas somam, a lista diz QUAIS. Some com uma conta só, onde
repetiria o número logo acima.

⚠️ **O CARTÃO NÃO ENTRA NELA**, e a recusa é a mesma de `GET /accounts/summary`,
que mantém `totalBalance` e `creditCardDebt` separados: acima da lista há um
TOTAL, e uma linha de dívida sob um total de saldo é lida como parcela dele. O
protótipo punha o cartão dentro de "Em conta" com saldo negativo; a tela mostra
o mesmo conjunto, sem a soma. Há teste pelo negativo, e outro que soma os
centavos das linhas em `BigInt` e exige que batam com `totalBalance` — lista que
diverge do total é pior que lista nenhuma.

**A PROSA DOS CARTÕES TEM `max-width`, e o número que justifica é medido.** Num
monitor de 1680px o cartão da Início tem **1312px**, e o parágrafo que explica o
saldo corria a **171 caracteres por linha** — 2,3× o teto tipográfico de ~75.

⚠️ **E as DUAS COLUNAS do protótipo não são o conserto disto**: metade da
largura ainda dá ~80 caracteres. Quem resolve é o teto (`70ch`, medido em 70),
que é o que Faturas já fazia com `42ch`. Duas colunas seguem sendo decisão de
layout possível; o que elas não são é a correção deste defeito.

⚠️ **A LISTA PRECISOU DE OUTRO TETO, E QUEM ACHOU FOI A CAPTURA DE TELA.** Com
o teto só na prosa, a lista esticava os 1312px e o nome da conta ficava a
~1000px do saldo dela: `justify-content: space-between`, que é o certo numa
largura razoável, vira o defeito na largura grande. A medição anterior tinha
contado caracteres por linha e voltado 70 — número certo sobre a coisa errada,
porque linha de duas colunas não tem "caracteres por linha". Com `34rem`: 544px
de lista e 407px entre nome e valor.

### O FIO DE CONTENÇÃO, e a proporção como única legenda

Quanto da dívida é esta fatura, desenhado sob o número da fatura: a largura
total do trilho vale a DÍVIDA, o traço interno vale a fatura, e a porcentagem
na ponta é a legenda.

**O rótulo de texto morreu de medição.** Com dívida de R$ 12.000,00 e fatura de
R$ 500,00 (4,2%), o traço tem 15px no telefone e 25px no desktop, e "nesta
fatura" tem **73px** — 4,4× e 2,8× mais largo que a marca que nomeia. "4%" tem
18px. Medido depois da troca: a razão rótulo/traço caiu de 4,4 para **1,20** no
telefone e para **0,72** no desktop.

**Um dispositivo, não dois.** O diagnóstico previa fio ligando os dois números
no desktop e barra sob a fatura no telefone. Virou um só, sob a fatura nas duas
larguras: fio atravessando a calha do grid quebra quando as colunas empilham
(abaixo de 40rem), e seriam duas geometrias para manter dizendo a mesma coisa.

⚠️ **QUANDO A FATURA É MAIOR QUE A DÍVIDA, NADA É DESENHADO.** A contenção
seria falsa, e o caso é real: a dívida deixa de fora as compras anteriores à
entrada do cartão. Medido na produção com dívida de R$ 0,00 e fatura de
R$ 455,00 — o fio some e a explicação em texto permanece. Também não se desenha
com dívida zero nem com negativo. Há teste para os três.

**A razão é `BigInt` sobre os centavos.** Dinheiro não vira `number` em ponto
nenhum: as strings viram dígitos, a divisão é inteira e exata, e só o RESULTADO
— porcentagem, que é geometria e rótulo — é número. Teste com valor acima de
2^53 prova isso.

**As pontas do traço são cota de desenho técnico, não barra de progresso:**
progresso vai de vazio a cheio no tempo; isto é uma razão entre dois números do
mesmo instante. E sem cor semântica — nem positivo, nem negativo, nem aviso: os
neutros de borda, mesma escolha da nota de evento corporativo, que agrupa sem
classificar.

**O TETO DE LINHA É EM `ch`, NÃO EM `rem`.** O `.basis` deste card tinha
`max-width: 48rem` — 768px fixos —, e `rem` não acompanha o corpo do texto: a
12px aquilo dava **112 caracteres por linha**, bem acima do teto de ~75. Com
`70ch`, 481px e 70 caracteres, medido. O aviso de cobertura não tinha teto
nenhum e ganhou o mesmo. `ch` é a unidade do problema, porque o problema É
contagem de caracteres.

⚠️ **O CARD DE INVESTIMENTOS É MAIS EXPLICAÇÃO DO QUE NÚMERO.** Medido em
29/08/2026 com uma classe de ativo: 403px, dos quais o número ocupa 67px e a
prosa em volta ocupa **142px** — `answers` (18), `doesNotAnswer` (36), a
legenda de valuation (23) e o aviso de cobertura (65). Com duas classes o card
foi a 585px. Nenhuma dessas frases é decoração: todas vêm da API e cada uma tem
razão registrada. Mas a proporção entre o valor e o que se diz sobre ele é a
maior do app, e isso é decisão de produto, não conserto — fica anotado, não
mexido.

### O BLOCO DE ATENÇÃO SÓ EXISTE QUANDO TEM O QUE DIZER

O estado vazio gastava **88px** medidos para dizer que não havia nada — 20px de
título, 21px de frase e 47px de moldura, 13% de um telefone de 667 — e era o
estado em que o bloco passava a maior parte do tempo. Hoje ele não renderiza.

⚠️ **A CONDIÇÃO NÃO É `items().length > 0`.** É
`items().length > 0 || partial()`, e a diferença é o caso perigoso: quando
TODAS as fontes falham não há item — porque não houve verificação —, e com a
condição óbvia a tela ficaria IDÊNTICA à de quem não tem pendência. Silêncio
com cara de boa notícia, num bloco que existe para avisar. Nesse caso a frase
muda para _"Não foi possível conferir se há algo pendente agora"_: dizer "parte
das verificações" quando nenhuma foi feita é falso.

⚠️ **`partial()` NÃO fala de apuração** — ele diz que uma das fontes DO PRÓPRIO
BLOCO falhou. A proposta original mandava-o para o rodapé do bloco do mês com
esse argumento, que era leitura errada da palavra; ele fica dentro do card, com
o que qualifica.

Os cinco desfechos, medidos na produção em 29/08/2026 (os dois de falha
forçados por patch de `fetch` — **o app usa o backend de `fetch`, não XHR**,
e patch só de `XMLHttpRequest` não intercepta nada):

| desfecho                     | card                 | altura |
| ---------------------------- | -------------------- | ------ |
| nada pendente                | **não existe**       | 0      |
| um item                      | existe               | 141px  |
| dois itens                   | existe               | 211px  |
| uma fonte falhou, com item   | existe               | 197px  |
| **todas as fontes falharam** | **existe, sem item** | 143px  |

**O aviso de cobertura do patrimônio NÃO virou item, e o critério é ação.** Os
três itens do bloco levam a um lugar onde se FAZ alguma coisa: pagar o DARF,
rever o orçamento, quitar o pendente. "Seu patrimônio está apurado só até 27/08"
não tem ação: quem publica a série é o Banco Central, e o texto da própria API
diz que o número sobe sozinho quando as taxas saírem. É contexto. Item sem ação
ensina a ignorar o bloco, e o valor dele é justamente todo item ser acionável.

**Nada de marcador de contagem na navegação, por ora.** Ele exigiria a casca
buscar pendências em TODA tela para desenhar um distintivo, e o app já paga
cold start de até 50s. O ganho é pequeno: a Início é onde se cai ao entrar.

### O PATRIMÔNIO MORA EM INVESTIMENTOS, e o card saiu da Início

A tela do patrimônio não tinha o patrimônio. Medido com uma posição real: o
primeiro número aparecia a **313px** do cabeçalho e era a QUANTIDADE de cotas;
o primeiro valor em reais, a 344px, era o preço médio. O total não existia em
lugar nenhum da página — quem o mostrava era a Início.

O bloco inteiro mudou de casa, e **três medições sustentam que o card não se
justificava mais na Início**:

1. **O aviso de cobertura viaja com o número.** Subir a tese sem ele faria o
   total de Investimentos mentir por omissão; subir com ele poria o mesmo aviso
   em duas telas. A regra da casa é que o qualificador fica colado no valor —
   então os dois foram juntos, uma vez só.
2. **Tamanho medido: 627px num telefone de 667** — mais que os outros três
   cards da Início somados (609px), 44% da página. Ele empurrava mês e atenção
   para fora da primeira tela.
3. **O assunto da Início é CAIXA.** O patrimônio não inclui o caixa, e ali
   respondia uma pergunta que o resto da tela não faz.

Resultado medido depois: a Início caiu de **1435px para 792px** e os três cards
passam a caber na primeira tela do telefone; em Investimentos o primeiro número
passou de 313px (uma quantidade) para **217px** (o total, no posto apurado).

**A tese fica ACIMA das abas**: o total é de tudo, e dentro de uma aba diria
respeito a metade do dinheiro — mesma razão pela qual a série e a projeção são
blocos, e não abas.

⚠️ **O bloco tem ESTADO PRÓPRIO, e não o `DashboardStore`.** O store é provido
pela Início e morre com ela; uma tela não pode depender do estado de outra para
mostrar o próprio assunto. O `DashboardService` já é `providedIn: 'root'`, então
é a mesma rota, não uma rota nova — mas as duas telas a chamam
independentemente.

⚠️ **A partir daqui, a Início não avisa mais que o patrimônio está parcial.**
Quem descobre é quem abre Investimentos. Se isso precisar voltar à Início, o
lugar é o bloco "precisa da sua atenção" — como ITEM, não como card de 627px.
Não foi feito: exigiria o aviso virar uma das fontes daquele bloco.

**Os quatro estados do bloco do saldo, medidos** (os dois últimos forçados por
patch de XHR na produção, em 29/08/2026):

| estado               | altura    | tem carimbo?     |
| -------------------- | --------- | ---------------- |
| com saldo            | 184px     | sim              |
| sem conta cadastrada | 116px     | sim ("Em conta") |
| **carregando**       | **95px**  | **não**          |
| **erro**             | **116px** | **não**          |

É a medição que sustenta o `<h1>` da Início viver na CASCA e não no carimbo do
bloco: em dois dos quatro estados não existe carimbo nenhum, e a página ficaria
sem título justamente enquanto carrega.

## Marca e cor

⚠️ **REFAÇA A CONTA DE CONTRASTE ANTES DE MEXER EM QUALQUER COR OU SUPERFÍCIE —
inclusive numa que "só" mudou de tom.** Cada valor da paleta foi fixado por uma
medição, e a medição diz o que quebra se ele mudar; trocar um hex sem refazer a
conta desfaz um argumento sem ninguém notar. **As contas estão em
`docs/decisoes/cor.md`** — tabelas de ΔE76, contraste e luminância da lavagem —
e a instrução também está em `shared/styles/_tokens.scss`, ao lado dos tokens.

Duas paletas, e a separação é regra: **marca e semântica não se misturam**.
Marinho (`--brand-base`, `--brand-mid`) e âmbar (`--brand-apex`) identificam o
produto; verde e vermelho só aparecem quando um número é positivo ou negativo.
Se a marca fosse verde, todo número positivo pareceria cromo e o verde perderia
força como sinal.

- **Nenhum dado consome `--brand-*`.** O âmbar em especial vive em dois lugares,
  ambos cromo: a faixa do topo do símbolo e a barra do item ativo da navegação.
- **O piso de distância perceptual da paleta categórica é ΔE76 25,6.** É este
  número, e não preferência, que proíbe a marca de tocar em dado: o âmbar da
  marca reprova contra `--warning` e contra `--class-cripto` nos dois temas.
- **A marca é aplicada inline** (`app-brand-logo`), nunca por `<img>`: dentro de
  `<img>` o SVG é documento isolado, as variáveis do tema não atravessam e a
  palavra cai no marinho — 1.33:1 sobre a página escura.
- **A palavra do lockup é Georgia, por decisão.** Instrument Serif nunca esteve
  embarcada. Ver `docs/aloca-marca.html`, que também registra que a paleta
  semântica de identidade dele diverge da do app (o "Atenção" de lá reprova em
  AA sobre o papel daqui).
- **As superfícies escuras são MARINHAS**, não neutras — a separação de camada
  no neutro dependia inteiramente da borda. E **não é o marinho do redesign**:
  o `#1b2a4a` dele É o `--brand-base` do tema claro, o mesmo hex significando
  "marca" num tema e "superfície" no outro.
- **A profundidade tem três dispositivos, nesta ordem**: o degrau de
  luminância, a sombra (`--shadow-md` basta — nada de 46px) e a borda. A nota
  antiga dizia que sombra some em fundo escuro; ela sumia porque a página era
  quase PRETA, e deixou de valer com o fundo novo.

### O ÂMBAR: cinco recusas, todas medidas

Âmbar em **cromo** (carimbo, link, chip ativo, botão) **entra no escuro** — foi
medido em 02/09/2026 e passa. As cinco recusas abaixo continuam de pé, e cada
uma existe para não voltar como omissão:

1. **Âmbar em DADO — recusado.** O âmbar da marca fica abaixo do piso de 25,6
   contra `--warning` e contra `--class-cripto`, nos dois temas.
2. **A rampa de âmbar do redesign nas classes — recusada inteira.** As quatro
   classes de ativo e as seis categorias de gasto saíam de `accent-300…700`:
   degraus do mesmo âmbar, abaixo do piso por construção.
3. **Ganho em âmbar e perda em cinza — recusados.** Contraria "nenhum dado
   consome `--brand-*`", e o cinza SILENCIA a perda em vez de nomeá-la. Ver
   `docs/redesign-mapeamento.md:175`.
4. **Âmbar no tema CLARO — recusado, e não é escolha: é ausência de espaço.**
   Sobre papel o âmbar do redesign reprova como texto, e todo âmbar legível
   sobre papel colide com `--warning` (o melhor caso fica em ΔE 16,9, bem abaixo
   do piso). Por isso `--chrome-accent` DIVERGE entre os temas de propósito:
   âmbar no escuro, carimbo azul no claro. Registrado com o número para ninguém
   tentar de novo daqui a seis meses achando que foi falta de vontade.
5. **O botão principal em âmbar — recusado.** Como fundo, o âmbar exige rótulo
   escuro (branco dá 3.04 no claro). O primário segue `#2b3e91`.

⚠️ **O âmbar do redesign (`--amber-200 #eec98f`) não serve nem em cromo**: fica
abaixo do piso contra `--class-cripto`, e os dois convivem no MESMO card em
Investimentos — o carimbo "Patrimônio · a mercado" a centímetros do ponto
laranja da classe Cripto. `--amber-100 #f7e2c1` é a linha: o cromo clareia até
sair do alcance do dado laranja.

**O BOTÃO PRIMÁRIO É CHEIO, e o redesign o desenha CONTORNADO.** A divergência é
de arquitetura de informação, não de cor: o `.btn--accent` dele tem os
**exatos** valores do chip ativo, e isso não é problema LÁ porque o redesign
nunca põe os dois na mesma tela. **O app põe** — "Novo lançamento" acima da
régua de chips, "Pagar fatura" ao lado das pílulas de mês. Portar o contornado
faria AÇÃO e FILTRO ATIVO virarem o mesmo elemento a poucos pixels de
distância. Cheio, o botão é a mesma cápsula da navegação ativa, pela mesma
razão: superfície de acento marca ESCOLHA, não estado de filtro. Ele é
SUPERFÍCIE, não texto, e por isso não cai na regra do âmbar em dado.

### A LAVAGEM: um radial, não três — e nenhum no claro

A amplitude da lavagem da página é **derivada, não escolhida**: ela só passeia
dentro da faixa que mantém o cartão separado dela.

- ⚠️ **UM RADIAL, NÃO TRÊS.** O linear já consome parte do orçamento; qualquer
  par de radiais do protótipo se SOMA onde eles se cruzam e estoura o teto. **O
  composto é o que conta** — medir linear e radial em separado é o erro que os
  alfas baixos existem para impedir.
- ⚠️ **NO CLARO NÃO HÁ RADIAL NENHUM, e não é esquecimento.** O cartão é
  `#ffffff`, L\* 100 — teto absoluto, sem headroom acima —, então a lavagem só
  pode ESCURECER e o risco nunca é contraste: é a página deixar de ler como
  papel. Um radial marinho a 5% põe `--text-muted` exatamente no fio da navalha
  do AA, e o radial ÂMBAR do protótipo vira mancha em vez de iluminação: mesma
  tinta, gesto oposto; papel não emite.
- A lavagem é **fixa à JANELA** (`body::before` com `position: fixed`), não ao
  documento: rolando junto, o gradiente esticaria numa página longa e a queda
  por tela deixaria de ser a medida. Não é `background-attachment: fixed`, que
  repinta a cada quadro no WebKit.

⚠️ **A lavagem intensa e o vidro são UMA PEÇA SÓ.** Foi por avaliá-los em
separado que o vidro ficou fora por uma rodada inteira. Os dois entraram juntos
em 03/09/2026, medidos juntos — ver "A RODADA DO VIDRO", que registra o que
continua OPACO e por quê. **A antiga seção "O VIDRO FICOU FORA" está revogada e
foi inteira para `docs/decisoes/cor.md`**; quem quiser reabrir a decisão precisa
ler lá por que os três argumentos dela caíram, e não reusá-los.

### TRÊS DEFEITOS DO PROTÓTIPO NO ESTREITO — vistos e RECUSADOS

Estão nas capturas de `design/telas` e **não devem ser portados achando que é
fidelidade**:

1. **Lançamentos**: o trio Entrou/Saiu/Sobrando quebra `R$` e `7.850,00` em
   duas linhas — o valor parte no meio.
2. **Ajustes**: o subtítulo do cartão ("Cartão de crédito · fecha dia 3")
   quebra em duas linhas e desalinha o saldo da direita.
3. **Lançamentos**: a régua de filtros corta "Pendentes" fora da tela, sem
   rolagem que o anuncie.

Da mesma família, e igualmente recusados: a **barra inferior de SEIS colunas**
com Ajustes (o app mantém cinco — a sexta leva o rótulo a 9,5px e o alvo a
~40px) e a **barra de status falsa do iOS** (9:41, sinal, bateria), que é
moldura de maquete.

### Duas dívidas de cor, declaradas e não corrigidas

⚠️ **`ACCOUNT_DOT_COLORS` — seis hex literais em TS pintando DADO na Início.**
`balance-block.component.ts` colore os pontos das contas com
`#e0a94f · #5888e7 · #5b8def · #828ea9 · #2fa36b · #6366f1`, escritos à mão no
`.ts`. É a mesma classe de defeito que `CLASS_COLORS` teve e que já foi
corrigida lá: hex congelado em TypeScript fica **fora de qualquer varredura de
`.scss`** e **não troca com o tema** — as seis cores são as mesmas no claro e no
escuro. E dois deles reprovam o piso: `#e0a94f` está a **ΔE 4,47 de
`--brand-apex`** e `#5b8def` a **ΔE 17,7 de `--primary`**, ambos abaixo de 25,6
— cromo e dado na mesma cor, que é justamente o que a regra proíbe.
**O que falta para resolver é uma rampa categórica de CONTA, que não existe**:
as quatro `--class-*` são de classe de ativo, não de conta, e não há token para
o que este slot pinta.

⚠️ **`--positive` e `--class-renda-fixa` são o MESMO hex, nos dois temas** —
`#0f6c4a` no claro, `#5ddaa4` no escuro, ΔE76 0,00. A consequência é que um selo
de classe "Renda fixa" e um valor positivo têm exatamente a mesma cor, e num
bloco de renda fixa os dois convivem. Não foi mexido: separar os dois é decisão
de paleta, e a informação sobrevive sem cor (o selo escreve o nome da classe, e
o `app-signed-value` escreve a palavra).

## O vidro — o material, e onde ele NÃO entra

⚠️ **NÃO ESCREVA `backdrop-filter` FORA DE `shared/styles/_material.scss`, E NÃO
ESTILIZE `.subnav` FORA DE `shared/styles/_subnav.scss`.** São cinco declarações
que precisam andar JUNTAS — tinte, desfoque, contorno, brilho da aresta e sombra
— para quatro superfícies; escritas soltas, elas divergem na primeira mudança. A
subnav já existiu em três cópias, com o mesmo comentário colado nas três.
`material.spec.ts` recusa as duas coisas. **As medições que fixaram os alfas e os
tintes estão em `docs/decisoes/vidro.md` — abra antes de mexer no material ou em
qualquer token lido SOBRE ele.**

⚠️ **LAVAGEM INTENSA E VIDRO SÃO UMA PEÇA SÓ.** Com a lavagem contida o vidro
quase não aparece — não há gradiente atrás para desfocar —, e lavagem intensa sem
vidro devolve a indeterminação, porque o cartão opaco não acompanha o fundo.
Avaliá-los em separado foi o erro que manteve o pacote recusado por uma rodada
inteira; eles entraram juntos em 03/09/2026 porque foram medidos juntos. Quem
reabrir qualquer um dos dois mede os DOIS.

⚠️ **A separação cartão→página é constante por construção, e é isso que se
protege:** o tinte fica FORA da faixa de luminância da página, então a mistura só
pode clarear. Um tinte DENTRO da faixa tem um ponto em que iguala o fundo e o
cartão desaparece — medido. Trocar o tinte sem refazer essa conta é o jeito de
reintroduzir isso sem ninguém ver.

### O QUE CONTINUA OPACO, e a lista é a regra

Vidro só onde há véu atrás ou onde nada legível passa. Esta lista é o que decide
onde aplicar vidro amanhã:

- **O campo de formulário** — é onde se ESCREVE. Translúcido, o contraste do que
  a pessoa acabou de digitar passaria a depender de ONDE o cartão está na página.
- **O rodapé grudento do diálogo** — ele passa POR CIMA do formulário que rola.
- **O painel do seletor de mês e o balão de termo** — abrem sobre a tela SEM véu,
  e os doze meses ficariam por cima da lista de lançamentos.

O diálogo, esse sim, é vidro: atrás dele há `--scrim`.

### A cápsula, e o glifo que não substitui o rótulo

- **CÁPSULA EM TODO ESTADO ESCOLHIDO.** Destino ativo, chip ligado, alternador
  Mês/Ano, mês selecionado, aba da subnav e botão são a mesma geometria. A aba
  sublinhada era o último sobrevivente de outro vocabulário, e dois jeitos de
  dizer "é esta que está aberta" obrigam quem lê a aprender os dois.
- **A barra inferior tem glifo E rótulo escrito.** ⚠️ O ícone é DECORAÇÃO: há
  teste exigindo os dois em cada item, porque a economia que alguém tenta fazer
  num alvo de 56px é justamente trocar um pelo outro.

### DUAS DO PROTÓTIPO QUE NÃO ENTRAM, com nome próprio

Registradas para não voltarem como omissão, como a variação por posição e o
"3 sem uso":

1. **"pagamento não agendado", no card de Faturas.** É TEXTO DE MAQUETE.
   Agendamento de pagamento de fatura não existe em tela nenhuma **nem na API** —
   conferido. A frase promete um recurso que o app não tem, e escrevê-la faria a
   tela afirmar um estado ("não agendado") de uma coisa que não é agendável.
2. **O círculo de "a fazer" no card de atenção** (`.tick`, quatro no export). É
   ENFEITE. Não existe estado de "dispensado" na API, e inventá-lo criaria uma
   resolução FALSA competindo com a real — pagar o lançamento, rever o orçamento.
   Marcar como resolvido sem resolver é exatamente o que este bloco existe para
   evitar: o valor dele é todo item ser acionável.

### As duas lacunas que a varredura do protótipo fechou (04/09/2026)

- **"Novo lançamento" no card de saldo da Início.** ⚠️ **É só DESKTOP,
  espelhando a regra do botão flutuante** — os dois entregam a mesma ação pelo
  mesmo `?novo=1`, e juntos seriam duas affordances para uma coisa só. ⚠️ Ele vem
  DEPOIS da lista de contas, e o protótipo o põe colado no número: o parágrafo
  diz de que o total é feito e a lista diz QUAIS contas o formam — os três são
  uma cadeia, e um botão no meio dela parte a explicação. **E ele não aparece no
  estado vazio**, porque sem conta cadastrada a API recusa qualquer lançamento.
- **"Importar da B3" em Ajustes › Cadastros.** ⚠️ É a única linha do card que é
  AÇÃO e não cadastro, e o que a justifica ali é o que ela faz com os cadastros:
  a importação cria corretora e ativo em lote. **Sem `detalhe`** — o protótipo
  escreve "Último arquivo: 12 jul 2026" e a API não devolve data de importação
  nenhuma. Há teste pelo negativo que recusa data na linha.

## ⚠️ YIELD ON COST NÃO É A VARIAÇÃO POR POSIÇÃO (09/09/2026)

**Esta entrada existe porque a confusão é praticamente certa.** Quem ler
"RECUSADA POR EXTENSÃO: a variação por posição" vai concluir que ela cobre
qualquer porcentagem por linha de Posições — e não cobre. São números
diferentes, com termos diferentes:

| eixo          | variação por posição (RECUSADA) | yield on cost (EXISTE)   |
| ------------- | ------------------------------- | ------------------------ |
| fórmula       | `valor / custo − 1`             | `proventos / custo`      |
| numerador     | precisa de **cotação**          | dinheiro que **chegou**  |
| responde      | quanto **rendeu**               | quanto **pagou**         |
| troca de base | sim (mercado/custo)             | não — os dois são ledger |
| provento      | **contamina** a razão           | **é** o numerador        |

Os três motivos daquela recusa eram o vazamento do provento, a porcentagem
escondendo o viés, e o denominador que muda de base. Aqui o provento MUDA DE
LADO — em vez de sujar o numerador, ele É o numerador —, e não existe valuation
em ponto nenhum da conta, então não existe troca de base. **E nada é calculado
no front**: a API devolve `yieldOnCost` pronto, com as recusas dela.

⚠️ **A recusa da variação continua de pé, e sem enfraquecer.** O que mudou foi
o ALVO do teste que a guarda — ver abaixo.

### As três defesas de LEITURA, e cada uma tem teste

O risco desta tela não é o número: é como ele se lê. Uma porcentagem numa
fileira de colunas de dinheiro lê como rentabilidade, que é exatamente o que a
recusa barrou.

1. ⚠️ **DISTÂNCIA.** Na lista (a visão primária) ele fica no lado DESCRITIVO,
   em linha própria — a ponta oposta à do `.val`, que é onde mora o valor de
   mercado e que o template já guardava com comentário próprio. Na tabela ele
   fica na coluna do **Custo total**, que é o denominador dele: o número mora
   COM o que ele divide, e nunca ao lado de "Valor hoje".
2. ⚠️ **RÓTULO.** "recebeu … do custo" nomeia o denominador dentro da própria
   frase. O verbo é **recebeu** — nunca "rendeu", "variação" ou um `%` nu.
3. ⚠️ **SEM SINAL E SEM COR.** Nada de `app-signed-value`: sinal e cor
   semântica fariam dele um RESULTADO. Mesma recusa da nota de evento
   corporativo — `--positive`/`--negative` marcam um número positivo ou
   negativo, e "recebeu 4,8% do custo" não é nem um nem outro.

**Medido, e é o número que sustenta a defesa 1:** na lista o vão horizontal
até o valor é de só **12px**, mas **não há sobreposição vertical** — o yield
cai numa faixa própria abaixo da do valor (344–360 contra 311–331), nos dois
temas e também no estreito de 390px. Os dois nunca ficam lado a lado, que é o
que o vão sozinho sugeriria.

⚠️ **O TESTE DA RECUSA MUDOU DE ALVO, e é para MAIS preciso.** Ele dizia
"nenhum `%` na linha" — bom proxy enquanto porcentagem nenhuma era legítima
aqui. Com o yield, o proxy passou a acusar o número certo. Hoje ele mira no
SLOT: `.val` não pode conter `%`, e o vocabulário do retorno
(`variação|rendeu|valorização|rentabilidade`) não pode aparecer em lugar nenhum
da linha. **É isenção estrutural, não nominal** — mover o yield para dentro do
`.val` volta a derrubar, e o mutante prova.

### O resto do desenho, e o que ele recusa

- ⚠️ **SEM PROVENTO LANÇADO A LINHA NÃO ESCREVE NADA — nunca 0%.** Zero não é
  um número apagado: é uma AFIRMAÇÃO sobre o papel, e falsa. O app não sabe se
  a empresa não pagou ou se a pessoa não lançou. Mesma recusa da barra de
  limite sem limite cadastrado.
- **`percent` passa de 100** quando a posição já pagou mais do que custou, e
  isso não é travado — é o caso que quem acompanha yield on cost procura.
- **A JANELA vem da API e sai UMA vez**, no rodapé, não por linha. Texto dela,
  não nosso: a tela que escrevesse "últimos 12 meses" continuaria afirmando a
  janela antiga no dia em que ela mudasse.
- **As recusas e a ressalva vão para o rodapé, deduplicadas** por
  `frasesDistintas` — as frases têm duzentas letras e as razões se repetem
  entre papéis. Na linha seriam cinquenta cópias, que é o defeito que
  `gainCaveats` já corrigiu.
- ⚠️ **A ressalva só entra quando há TAXA**, pela mesma medição da rodada do
  CDI: sem número ela qualifica coisa nenhuma, e na recusa pela base de custo
  as duas nomeiam os mesmos valores.

### ⚠️ O QUINTO FALSO POSITIVO DO INSTRUMENTO DE LARGURA

A varredura passou a acusar **três prosas longas** que não são prosa: as
próprias `li.row` da lista. O predicado varre `p,li,dd,span,figcaption` com 80+
caracteres de `textContent` e mede a LARGURA DA CAIXA — e a linha é um flex de
duas pontas, não um parágrafo. Antes do yield a `.row` tinha 37 caracteres e
passava sob o limiar; a terceira linha a empurrou para cima dele.

**Conferido que não há defeito escondido:** `.meta` e `.yoc` rendem UMA linha
cada, a 76 caracteres de caixa, e a nota do rodapé quebra em 3 linhas a 73 —
o teto de `70ch` está valendo. Fica ao lado dos quatro já conhecidos
(cabeçalho de página, cabeçalho de `<app-card>`, linha limitada em 34rem e o
`.day` de Lançamentos).

### O que a passada mediu (Chrome headless, contra a API real)

| medição              | escuro | claro  |
| -------------------- | ------ | ------ |
| contraste do yield   | 4,66:1 | 5,83:1 |
| face do número       | Plex   | Plex   |
| `%` dentro do `.val` | não    | não    |
| rolagem horizontal   | 0      | 0      |

No estreito (390px): a frase inteira sem quebrar, linha de 115px, sem
sobreposição vertical, zero rolagem e nada mais largo que a viewport.

## Duas vozes: a interface e o número

A Archivo é a voz da INTERFACE. A **IBM Plex Sans** é a voz do NÚMERO, e só
dele — não entra em título nem em corpo. Rodada de direção visual, escolhida
contra um espécime com quatro faces em três contextos, não por descrição.

**A face não tem como vazar para texto, e a garantia é do ARQUIVO, não do
seletor.** `public/fonts/plex-figures-var.woff2` é um subconjunto de 6,7 kB
(contra 59,7 kB da Archivo) cujo `cmap` foi inspecionado antes de instalar:
espaço, `%`, vírgula, hífen, ponto, `0-9`, nbsp e o sinal de menos.
**Nenhuma letra existe dentro do arquivo.** Aplicada a um parágrafo por engano,
a pilha rende os dígitos em Plex e todo o resto cai na Archivo pelo
`unicode-range`. Medido no app: dígitos 600,0 px com a pilha contra 575,8 px
só na Archivo; letras 266,2 px nas duas.

O preço declarado: em `R$ 1.234,56` o `R$` sai em Archivo e os dígitos em
Plex. É o desejado — a moeda é marca, não figura.

**O `font-stretch: 112%` saiu da `.ui-figure`.** A largura expandida era o
jeito de a Archivo dar voz própria ao número girando um slider da mesma face;
com a Plex a voz vem da FACE, e esticá-la seria desenhar por cima do desenho
dela.

**Os três postos, por SIGNIFICADO e não por posição na tela** — antes o corpo
do número decorria de onde ele calhava de estar, e o herói da Início competia
com o total de uma tabela por acidente de layout:

| posto                               | o que é                             | corpo    | peso |
| ----------------------------------- | ----------------------------------- | -------- | ---- |
| `is-apurado`                        | o número que a tela existe para dar | 2.25rem  | 600  |
| `.ui-figure` (fechamento)           | o que fecha uma lista ou cascata    | 1.375rem | 600  |
| `td.numeric`, `.tabular` (corrente) | um número entre trinta              | herdado  | 500  |

**A ESCALA DO ÍCONE É SEPARADA, e existe desde a rodada de sistema**
(`--icon-sm` 1rem · `--icon-md` 1.25rem · `--icon-lg` 1.5rem). Ícone não é
tipografia, e misturar os dois foi o que produziu, no material de origem, seis
corpos indistinguíveis (13 · 14 · 15 · 17 · 19 · 22) para 24 ocorrências.
Medido: dos 216 `font-size` do redesign, 24 eram ícone — separá-los dissolve a
faixa de 19 a 24px, onde havia seis corpos de TEXTO para 14 ocorrências e depois
da separação sobra zero.

**A tradução do redesign para estes tokens está em `docs/redesign-mapeamento.md`**,
e ela é normativa nas rodadas de tela: espaçamento (225 ocorrências fora da grade
→ 15 regras, deslocamento máximo ±2px), tipo (24 corpos → 6 degraus de texto, 3
postos de figura, 3 de ícone) e raio (12 → 4). Nenhuma linha de lá cria token.

⚠️ **Dinheiro numa cascata precisa da classe `.tabular`.** O posto corrente é
por CLASSE, e `<dd>` sem classe fica em Archivo — foi o que aconteceu na
primeira passada: a cascata do resgate saiu com intermediários em Archivo e o
fechamento em Plex, duas faces na mesma coluna. Quem escrever `<dd>` com valor
monetário marca `.tabular`, senão a coluna volta a ter duas vozes.

**HAVIA UM TERCEIRO JEITO DE DIZER "ISTO É FIGURA", E ELE NÃO TINHA CLASSE.**
Além de `.tabular` e do `td.numeric` das tabelas, doze slots declaravam
`font-variant-numeric: tabular-nums` à mão no `.scss` do componente — invisível
para qualquer busca por classe. A face entrou nos dois primeiros e não no
terceiro: medido na produção em 28/08/2026, minutos depois do deploy, a Início
mostrava R$ 5.146,24 em Plex no herói e o MESMO R$ 5.146,24 em Archivo na
legenda logo abaixo. A lista dos doze é o mapa do dinheiro do app — saldo de
conta, apuração do IR, série de lançamentos, cascata do resgate, ano do seletor
de mês, `signed-value` (que é quase toda linha), fatura, dívida, orçamento,
projeção.

Hoje existe **um jeito só**: `@include fig.figura` (`shared/styles/_figure.scss`),
e `figure-face.spec.ts` recusa `tabular-nums` declarado fora dele, nomeando o
arquivo. Duas propriedades desse arranjo:

- **O mixin não fixa PESO.** Peso é posto, e posto tem classe própria; o slot
  que já decidiu o peso dele — um `<strong>`, um total — continua decidindo.
  Por isso a correção não mudou o peso de nada na tela.
- **A guarda lê CÓDIGO-FONTE, e é a única do projeto que faz isso.** O defeito
  não aparece em DOM de teste: jsdom não aplica estilo de componente e o runner
  renderiza um componente por vez, quando a falha é justamente dois componentes
  na MESMA tela. `import.meta.glob` com `?raw` foi tentado antes e devolveu o
  `.scss` já COMPILADO — parcial só com mixin vira string vazia, e o teste
  passava sem ler nada.
- ⚠️ **A varredura começa em `src/`, não em `src/app/`.** A décima segunda
  ocorrência morava no `styles.scss` da raiz, e a primeira versão da guarda
  dizia que não existia nenhuma. Quem achou foi o CSS PUBLICADO, lido por
  `curl` — de novo as duas medições, e de novo foi a de fora do navegador que
  desempatou.

### O POSTO É GARANTIA, NÃO DISCIPLINA — e o que sustenta isso

**A regra global é mais fraca POR CONSTRUÇÃO**, e é esse fato que decide tudo
aqui: o Angular acrescenta `[_ngcontent-x]` a cada seletor composto do
componente, então `.tile[_ngcontent] strong[_ngcontent]` nasce com mais
especificidade do que qualquer `.ui-figure` escrito no global, que não tem
atributo nenhum. Não é descuido de quem escreveu o Fiscal; é o padrão.

As saídas foram MEDIDAS no navegador contra essa forma real de seletor:

| caminho                          | medido                                                                           |
| -------------------------------- | -------------------------------------------------------------------------------- |
| `@layer posto { … }`             | **PIORA** — estilo sem camada vence camada, e o CSS de componente sai sem camada |
| `.ui-figure.ui-figure.ui-figure` | perde — (0,3,0) contra (0,3,1), e `.tile.withheld` responde com (0,4,1)          |
| **`!important`**                 | **ganha**, inclusive contra o seletor de componente mais específico              |

Por isso o corpo e o peso do posto são `!important`, com a medição escrita no
`_base.scss` — e há teste que derruba se alguém tirar. `is-apurado` continua
por cima (36px medidos), porque entre importantes decide a especificidade.

⚠️ **A garantia de VERDADE é outra, e fica registrada como o caminho certo:**
o número morar DENTRO de um componente encapsulado (`<app-money>`), que declara
o corpo no próprio `:host`. Seletor de fora não alcança o interior, e
**declaração direta vence herança sempre** — medido. Vale a rodada em que
`<app-money>` já for o caminho de todo dinheiro; até lá, o `!important` é o que
impede o acidente.

### A face é do SLOT QUE CARREGA UM VALOR

Regra única, que fechou as duas decisões que estavam em aberto:

- **Dinheiro dentro de frase recebe a face** ("plano de R$ 1.200,00"). Se o
  número trocasse de face conforme estivesse numa célula ou numa frase, a face
  voltaria a ser propriedade do LUGAR — o defeito que os postos tiraram. É
  seguro por construção: o arquivo não tem letra, então só os dígitos mudam.
- **Data em coluna recebe a face.** É lida em coluna, comparada linha a linha e
  alinhada por `tabular-nums` — as três razões que puseram a face na coluna de
  dinheiro ao lado. Medido depois: data em Plex com peso 400 (o da linha),
  valor em Plex 500, descrição em Archivo.
- **Numeral dentro de PALAVRA não recebe** (`PETR4`, `13º e férias`): ali a
  face partiria a palavra em duas.

**As duas entram por `.ui-figure-inline`, que é o mixin puro — face e
alinhamento, sem peso e sem corpo.** `.tabular` traria o peso corrente (500), e
500 no meio de um parágrafo de 400 faria o número saltar por PESO, que não é o
que a face diz. Há teste pelo negativo: `font-weight` ou `font-size` nessa
regra derruba.

⚠️ **`POST /transactions` RESPONDE ARRAY**, mesmo para lançamento simples de
uma parcela — é a mesma forma do `card-purchase`. O serviço já normaliza
(`post<Transaction | Transaction[]>` seguido de `Array.isArray`), então o app
está certo; quem escrever script contra a API direto e ler `resposta.id` recebe
`undefined` e leva um 400 `"Validation failed (numeric string is expected)"` do
`ParseIntPipe` na chamada seguinte. Aconteceu aqui, várias vezes, antes de eu
medir a forma.

## Ícones — vendorizados, decorativos, e o ladrilho sem cor

**OS DESENHOS SÃO VENDORIZADOS, pelo mesmo critério da fonte:** nada que
dependa de rede de terceiro em tempo de render. São 13 `path` do **Phosphor
Icons 2.1.1, peso `regular`, MIT**, copiados de `@phosphor-icons/core` para
`shared/components/icon.component.ts`. **Não há dependência em
`package.json`** — 13 formas fixas não justificam um pacote, e um pacote de
1.500 ícones para usar 13 é peso que o tree-shaking de um mapa de strings não
tira.

⚠️ **NÃO É FONTE DE ÍCONE, e a analogia com a Plex aponta para o outro lado.**
A Plex é fonte porque TEXTO precisa de fonte; ícone não. Medido: **4.341 bytes
de path contra os 6.700 do subset da Plex** — menor, sem requisição, sem FOIT,
e sem o modo de falha do ícone-fonte, que é renderizar tofu ou o glifo errado e
ser lido por leitor de tela como caractere de área de uso privado.

**A ESCALA `--icon-*` BASTA PARA O ÍCONE, e ganhou consumidor.** Ela existia
desde a rodada de sistema com **zero** usos. O protótipo desenha 19px e
`--icon-md` é 20 — 1px não justifica um quarto degrau numa escala criada
justamente para dissolver a faixa de 19 a 24px. **O ladrilho não é ícone, é
superfície**, e não ganhou token global: ele é componente, e os 36px
(`--icon-md` + `--space-2` dos dois lados, na grade de 4, contra os 34 do
protótipo) vivem no `:host` dele. Raio `--radius-lg` (12), não os 11 do
protótipo — um pixel não vale um quinto degrau numa escala reduzida de 12 para 4.

### O LADRILHO NÃO PINTA POR CARD

As quatro cores do protótipo parecem sistema e não são. Mapeadas contra os
cards: âmbar em Patrimônio, DARF e avatar; azul em Agosto, Compras, Posições e
Mês a mês; cinza em Fatura, Nubank, projeção e Contas; vermelho em "Precisa de
você". Nenhuma regra sobrevive — projeção é cinza e patrimônio é âmbar, fatura
é cinza e DARF é âmbar. É VARIEDADE, com uma exceção: o vermelho da atenção.

⚠️ **UM SLOT QUE ÀS VEZES É SEMÂNTICO E ÀS VEZES É DECORATIVO NÃO É NEM UM NEM
OUTRO.** Se três cores não querem dizer nada, a quarta não consegue dizer. E a
medição fecha:

| cor do ladrilho    | colide com     | ΔE76                             |
| ------------------ | -------------- | -------------------------------- |
| âmbar `#e0a94f`    | `--brand-apex` | **4,47**                         |
| cinza `#8e9bb8`    | `--brand-mid`  | **0,00 — o MESMO hex**           |
| vermelho `#ef6b5b` | `--negative`   | **22,5**, abaixo do piso de 25,6 |
| azul `#5b8def`     | `--primary`    | **17,7**, abaixo do piso         |

Duas colidem com a marca e duas com a semântica abaixo do piso — escolha
decorativa e sinal de verdade vestindo a mesma cor. Some-se o contraste: o
protótipo põe ícone quase-branco sobre os quatro, dando **1,93:1 a 2,96:1**, os
quatro reprovando o 3:1 de objeto gráfico.

O ladrilho é NEUTRO (`--surface-sunken`, ícone em `--text-muted`) e só toma cor
do `tone` do `<app-card>`, que já existe e é fechado. Cor por assunto exigiria
um eixo semântico com regra, e o app não tipa card.

### ÍCONE É DECORAÇÃO, SEMPRE — nunca conteúdo

É a única regra que sobrevive aos dois casos. Ao lado de texto, o ícone repete
o rótulo. Sozinho num controle, ele PARECE ser o rótulo — e o protótipo nomeia
esses botões com `title`, que é dica de mouse: some no toque e é nome acessível
de última instância. Nos dois casos o ícone leva `aria-hidden`; quem precisa de
nome é o CONTROLE.

`shared/testing/icon-guard.ts` cobra as duas metades, e a segunda é a que pega
defeito: **controle cujo conteúdo visível é só ícone e que não tem nome
próprio**. ⚠️ **`title` não conta ali, de propósito** — aceitá-lo faria a guarda
passar exatamente no caso que ela existe para pegar. Os dois mutantes foram
rodados contra os componentes REAIS e matam: tirar o `aria-hidden` derruba 6
testes; pintar o ladrilho de `--brand-apex` derruba a leitura de fonte.

⚠️ **O JSDOM NÃO APLICA `:host` — medido, e um teste meu já passou por isso.**
A primeira versão do teste do ladrilho lia
`getComputedStyle(tile).background` e afirmava que ele não continha `--brand`:
o jsdom devolve `rgba(0, 0, 0, 0)` para o fundo e **vazio** para `width` e
`borderRadius`. A asserção passava por não estar olhando — oitava ocorrência da
forma. (Não contradiz o registro de que o jsdom aplica estilo de componente:
aquilo vale para seletor de CLASSE dentro da view; `:host` vem da view do PAI.)
Hoje a asserção é leitura de FONTE, como nas duas guardas de `.scss`.

⚠️ **E é por isso que estes dois componentes usam `.scss` separado, não `styles`
inline.** Inline no `.ts` eles ficam invisíveis para `lerScss`, e portanto para
`figure-face` e `spacing-grid` também. O `money.component` ainda é inline e está
nesse ponto cego.

## Navegação e toque

- **Cinco destinos**, **barra de pílulas no CABEÇALHO** a partir de 900px e
  barra inferior abaixo disso.

  ⚠️ **ELA ERA LATERAL, e a troca fechou a maior divergência visual que
  restava.** A lateral fixa de 15rem era a primeira coisa que se via em
  qualquer tela, e eu **nunca a portei nem a listei** nas seis rodadas de
  aproximação — reportei conteúdo de tela e nunca a casca. O redesign tem a
  cápsula centralizada no topo; o app tinha uma coluna à esquerda.

  A garantia que já valia continua: a lista de destinos é UMA (`items`) e
  alimenta as duas barras, e só um marco de navegação existe na árvore de
  acessibilidade em cada largura — a outra sai por `display: none`, não por
  remoção do DOM. **Medido depois:** a 1680px a barra do topo é `flex` e a
  inferior some; a 386px o inverso, com um marco visível em cada caso e alvo
  de 56px na inferior.

  ⚠️ **A CASCA NUNCA TEVE TESTE DE DOM, e o spec dela AFIRMAVA que tinha.** O
  docblock de `shell.component.spec` dizia que o DOM era exercitado em
  `settings.component.spec` — e não era, por spec nenhum. É a mesma forma de
  "varredura que não foi testada": a afirmação sobreviveu porque ninguém a
  conferiu. Hoje há um describe de DOM ali, com o teste pelo negativo que
  derruba se a lateral voltar.
  Faturas subiu de aba de Lançamentos a destino, porque as abas de Lançamentos
  são visões do MESMO recorte de mês e Faturas não usa o mês — aba que não
  obedece à barra de abas promete um filtro que não existe. **Ajustes continua
  na engrenagem**: é cadastro, não assunto, e a sexta coluna levaria o rótulo a
  9,5px e o alvo a ~40px.

- ⚠️ **QUEM ACENDE NA BARRA É `navAtivo`, NÃO `routerLinkActive`.**
  `/lancamentos/faturas` é FILHO de `/lancamentos` na árvore de rotas e IRMÃO
  na navegação; a diretiva casa por prefixo e não sabe excluir um ramo, então
  os dois acendiam juntos — a barra dizendo que se está em dois lugares. Mover
  a rota resolveria e sai caro: a URL é superfície do produto e já está
  publicada. O predicado é exportado e testado por rota, com a propriedade
  "exatamente um marcado" afirmada em todas elas.
- ⚠️ **OS RÓTULOS DA BARRA SÃO ABREVIADOS, e o estouro é ANTERIOR à quinta
  coluna.** Medido com a Archivo real a 13px/600 (peso do item ativo, pior
  caso): "Lançamentos" 81,5px e "Investimentos" 84,8px contra 77,8px de largura
  útil com QUATRO colunas a 375px — e `flex: 1` não encolhe abaixo de uma
  palavra que não quebra, então quem ficava mais largo que a tela era a barra.
  A barra usa `Lanç.` e `Invest.`; a lateral segue com o nome inteiro, e o
  `aria-label` também — leitor de tela ouve "Investimentos". **Abreviatura, não
  outra palavra**: "Carteira" daria um segundo nome a um destino cuja tela diz
  o primeiro. Conjunto medido: Início 32,7 · Lanç. 33,2 · Faturas 45,3 ·
  Invest. 40,4 · Fiscal 35,8, contra 48px de útil a 320px.
- A lista dos destinos é uma só e alimenta as duas barras; `display: none` na
  que não vale é o que impede dois marcos de navegação na árvore de
  acessibilidade.
- `env(safe-area-inset-bottom)` na barra e no `padding-bottom` do conteúdo.
- **Botão flutuante só na Início e em Lançamentos**, e só no mobile: nas outras
  telas a ação principal já mora no cabeçalho.
- **44px de alvo de toque** por `pointer: coarse` e abaixo de 900px — não no
  ponteiro, onde ficaria desproporcional.
- Campo de valor usa `appDecimalMask` (máscara pt-BR **textual**, sem conversão
  para `number`). Rótulo sempre acima do campo; o app não tem `placeholder`
  fazendo papel de rótulo.
- **A máscara é reaplicada a cada tecla, então precisa ser IDEMPOTENTE sobre a
  própria saída.** Ela quebrou por isso: inseria o ponto de milhar e, na tecla
  seguinte, lia esse ponto como separador decimal — digitar `4250,80` dava
  `4,25080`, mil vezes menor e em silêncio. Todo valor de mil para cima com
  centavos era corrompido, em todo campo de dinheiro do app. Os testes só a
  chamavam UMA vez, sobre o que a pessoa digitou; agora há teste que digita
  tecla a tecla e teste de `mask(mask(x)) === mask(x)`.

## Acessibilidade e casca — o que é garantia estrutural

Fechado a partir de auditoria medida na produção (26/08/2026). O que está aqui
é regra, não preferência: cada item tem teste e cada teste morreu por mutação.

**A BARRA INFERIOR NÃO SOBREPÕE O CONTEÚDO — ela é linha do layout.** Abaixo de
900px a casca é uma coluna de `100dvh` (cabeçalho, corpo que rola, barra), e
quem rola é `.shell-content`. Antes a barra era `fixed` e o conteúdo reservava
espaço com `padding-bottom`: isso resolve só o FIM da página, e o defeito não
estava lá. Medido no estado vazio de Lançamentos: o botão "Novo lançamento"
caía 12px por baixo da barra no meio da tela, e `elementFromPoint` na base dele
devolvia o item de NAVEGAÇÃO — tocar na ação principal levava para outro
destino. Sumia ao rolar, então parecia intermitente. `min-height: 0` no
`.shell-body` é o que permite o filho encolher; sem ele a coluna estoura os
100dvh e a barra sai da tela. O botão flutuante CONTINUA sobreposição, e por
isso continua com reserva no fim.

**O diálogo torna o fundo `inert` e trava a rolagem.** O ciclo de Tab já
existia e funciona — a auditoria disse que não, e estava errada: a medição
tinha dado `.focus()` num link do cabeçalho antes de contar as tabulações.
O que faltava de verdade: `inert` (o ciclo de Tab não cobre clique, `.focus()`
de terceiros, ⌘F nem cursor virtual de leitor de tela) e trava de rolagem. É
ATRIBUTO, não a propriedade `.inert`: o jsdom não implementa a propriedade, e
usá-la daria teste verde sobre página sem efeito. A varredura sobe a árvore
marcando IRMÃOS do caminho — o diálogo é descendente da tela que o abriu, e
marcar ancestral o apagaria junto.

⚠️ **`keydown.tab` do Angular casa APENAS com Tab sem modificador.** O ramo de
shift+Tab do ciclo existia e nunca era chamado: faltava
`(document:keydown.shift.tab)`. Teste de navegador não pegou — com o foco no
meio de um formulário longo, oito shift+Tabs andam para trás sem alcançar a
borda. Quem pegou foi o teste que dispara a tecla NA primeira borda.

**Campo inválido diz isso sozinho, e não só com cor.** `ControlA11yDirective`
casa com `[formControlName]` e dá `aria-invalid`, a classe `is-invalid` (anel
`box-shadow: inset` — não `border-width`, que empurraria o layout, nem
`outline`, que é do foco e precisa poder aparecer junto) e o
`aria-describedby`. `FormA11yDirective` leva o foco ao primeiro inválido no
submit. As mensagens têm `role="alert"` e o glifo ⚠, que é o sinal que não
depende de enxergar vermelho. Cada formulário precisa IMPORTAR as diretivas —
é o preço do standalone.

⚠️ **`aria-describedby` é recalculado por `MutationObserver`, não por
`effect`.** Um campo tem DOIS `app-field-errors`: o local, dentro de um `@if`
que só existe depois do toque, e o das mensagens da API, sempre presente e
quase sempre vazio. Fixando os ids uma vez só, a ligação apontava para o
segundo — medido na tela: resolvia, e o texto descrito vinha VAZIO. Com
`effect` também não funcionou: a ordem da detecção de mudanças não garante que
o `@if` já materializou o nó. Só entram elementos COM texto.

⚠️ **`NgControl.control` é `null` no construtor da diretiva** — `formControlName`
só resolve depois do primeiro `ngOnChanges`. A assinatura de `control.events`
mora no `ngOnInit`; no construtor ela nunca acontecia, com build verde.

**A ação primária do diálogo é `sticky` no rodapé, em TODOS os diálogos.** Não
a partir de um número de campos: um limiar faria o botão mudar de lugar entre
diálogos conforme o formulário crescesse. Em diálogo curto o `sticky` não faz
nada. Medido antes: no lançamento (9 campos) o "Salvar" ficava em y=984 num
viewport de 667. A regra mora em `styles.scss`, não no componente — conteúdo
projetado carrega o atributo de encapsulamento de QUEM abriu o diálogo.

**UM DESTINO, UM NOME.** O `<h1>` de Lançamentos dizia "Transações" enquanto a
navegação e a URL diziam "Lançamentos" — segundo nome para o mesmo lugar, e a
tela de destino não pode contradizer o menu que levou até ela. É a mesma regra
que recusou "Carteira" no lugar de "Investimentos" no rótulo da barra. Há teste.
⚠️ **E a mesma regra cobrou Ajustes depois.** A parentética que ficava aqui
dizia que "Ajustes › Perfil continua com nome próprio de propósito: é
sub-página, não o destino" — leitura errada do roteamento. `/ajustes` é o
ÍNDICE do destino, e a tela dele tem perfil, contas, sessão e sobre dentro:
chamá-la de "Perfil" dava um segundo nome ao destino e prometia uma tela que
ela não é. Hoje o `<h1>` diz **Ajustes** e a primeira aba da subnav diz
**Geral**. As outras quatro (Contas, Categorias, Corretoras, Ativos) seguem com
nome próprio — essas são sub-páginas de verdade, e cada uma continua tendo
exatamente um `<h1>`.

A subnav também ganhou `ariaCurrentWhenActive="page"`, que era a metade que
faltava: `routerLinkActive` põe CLASSE, que é cor, e quem navega por leitor de
tela não recebia nada dizendo qual seção está aberta.

**A TABELA DE MAPEAMENTO MAPEIA POR TAMANHO; O POSTO CERTO DEPENDE DO PAPEL.**
Primeira tela em que a tabela foi de fato aplicada — Faturas já estava migrada
e não teve o que traduzir. Em Lançamentos ela cobriu 13 das 15 conversões
sozinha (a tela estava PARCIALMENTE migrada: 9 usos de `--space-*` e 10 de
`--text-*` já existiam, e o que faltava era tipo, não espaçamento); as duas que sobraram eram `0.875rem` (14px), que a tabela manda para
`--text-base` (15px) porque no protótipo aquela faixa era rótulo de linha de
lista. Aqui 14px é NOTA de formulário e LISTA COMPACTA de parcelas, e os dois
papéis o app já escreve em `--text-sm` — arredondar para cima faria deles o
maior texto secundário da tela, acima do `.regime`, que diz coisa mais
importante. **A tabela é ponto de partida, não sentença**: quando o tamanho de
origem cai entre dois postos, quem decide é o papel do slot.

**As três abas de Lançamentos carregam o mês, Faturas inclusive.** Faturas não
USA o mês, e era por isso que o link nascera sem ele: a ida apagava o `?month`
e a volta caía no mês corrente, com a mesma tela e outros números. A barra
inferior e a lateral continuam sem mês de propósito — são destinos de topo.

**`.ui-control` carrega a aparência de um controle, separada do layout do
campo.** Estava só dentro de `.ui-field`, então todo controle fora de um campo
rotulado caía no widget cru do navegador: o filtro "Conta" de Lançamentos
media Arial, borda `rgb(133,133,133)`, cantos retos e 19px ao lado de botões
de 39px.

**Campo de dinheiro abre no formato da TELA.** `toDisplayDecimal` na
inicialização: sem ele o saldo inicial abria `1234.56` numa tela toda em
`R$ 1.234,56`, e só virava vírgula depois da primeira tecla.

**DÍVIDA DECLARADA — os 16 valores de espaçamento fora da grade de 4** (`.block`
com 17.6/22.4px, `.ui-figure` com 2.4/13/14.4px, `li` com 5.6px, `p.muted` com
15px) continuam lá. São `rem` escritos à mão convivendo com os tokens
`--space-*`; mexer neles é decisão de sistema, não conserto, e ficou para a
rodada de direção visual.

## PWA

Instalável, com service worker só em produção.

- O manifest aponta para os appicons que já existiam, com **`purpose: "any"`**.
  Nada de `maskable` enquanto não existir variante com fundo sangrando até a
  borda — o Android come ~20% da borda e cortaria os cantos arredondados.
- **Nenhum `dataGroup` no `ngsw-config.json`.** A casca é cacheada; resposta de
  API, nunca. Saldo e apuração vindos de cache sem data visível seriam pior do
  que a tela vazia.
- **Versão nova RECARREGA SOZINHA quando não há o que perder.** O worker serve
  a casca cacheada e só troca de versão num carregamento posterior ao
  download; sem ninguém escutando o `SwUpdate`, publicar deixava de ser o
  mesmo que entregar. Deixar a recarga sempre a cargo de quem usa tinha um
  preço que apareceu em três conferências seguidas: a aba aberta segue no
  build antigo, e quem confere o deploy mede a versão velha achando que mediu
  a nova.

  Quem decide é o `UnsavedWorkService`, e **o critério não é uma lista de
  telas** — lista funciona no dia em que é escrita e apodrece na primeira tela
  nova, com esquecimento silencioso. São quatro provas, todas centrais:

  1. **Diálogo aberto** (`app-modal` no DOM) — é o único componente de diálogo
     do app.
  2. **Formulário sujo** (`form.ng-dirty`) — o Angular marca o próprio `<form>`
     em todo formulário reativo. Não há registro a fazer.
  3. **Interação desde a última navegação** (`input`/`change` escutados no
     documento, em captura; zerados no `NavigationEnd`) — é o que cobre o que
     NÃO mora em formulário. O caso concreto é a importação da B3: preview e
     mapeamento de corretoras vivem em signals, e nenhuma prova de DOM os vê —
     mas para chegar até ali foi preciso escolher um arquivo, e isso é
     `change`.
  4. **Escrita em voo** — prova de rede, não de tela. Um clique em "Pagar" não
     digita nada e não abre diálogo; recarregar no meio do `POST` deixaria a
     pessoa sem saber se pagou.

  O conservadorismo é assimétrico: qualquer prova positiva BLOQUEIA. Errar
  bloqueando custa uma faixa a mais; errar liberando custa o que a pessoa
  digitou. Havendo o que perder, vale o de antes — a faixa fica até ser
  atendida ou dispensada, e o botão dela recarrega mesmo com trabalho na tela,
  porque aí a escolha é de quem clica. A decisão é tomada UMA VEZ, no
  `VERSION_READY`: recarregar depois, no meio de outra coisa, seria a surpresa
  que isto existe para evitar. `blockedReason` guarda o motivo para quem for
  investigar.

  ⚠️ **`unrecoverable` continua só anunciando.** Ali o cache quebrou e a
  recarga é a saída, mas não há garantia de que a tela esteja vazia — e
  recarregar por cima de trabalho, no exato momento em que o app está
  quebrado, é a pior hora para surpreender.

- ⚠️ **CONFERIR DEPLOY: `curl` desempata, `fetch` de dentro da página NÃO.**
  Achado em 27/08/2026. O service worker intercepta `fetch` ANTES de qualquer
  política de cache: `cache: 'no-store'`, `?t=<timestamp>` e
  `Cache-Control: no-cache` são todos resolvidos pelo worker a partir do cache
  dele, e a resposta volta com cara de rede. Medir o deploy assim mede a
  versão que a ABA tem, não a que o servidor publicou — e nesta sessão o
  diagnóstico quase se enganou por isso.
  - **Para saber o que o servidor publicou:** `curl` (ou qualquer coisa fora
    do navegador) contra `ngsw.json` e os chunks. É o único caminho que não
    passa pelo worker.
  - **Para saber o que a aba está executando:** medir no DOM (uma marca do
    build novo em elemento renderizado), nunca refazendo o download.
  - As duas perguntas são diferentes e precisam das duas medições: chunk
    publicado com a tela na versão anterior foi exatamente o caso das três
    conferências desta sessão.

- **`@angular/service-worker` tem versão fixa** (`22.1.2`, sem circunflexo): o
  peer exige `@angular/core` exato. Ao subir o Angular, subir este junto.
- Mexeu em dependência: `npm run lock:regen` e `npm run lock:verify` antes do
  push.

## Guardas de estilo e de superfície — o que elas cobram, e o que elas não veem

⚠️ **ANTES DE CONFIAR NUMA GUARDA, DÊ A ELA UM CASO QUE ELA DEVE PEGAR E
CONFIRME QUE ELA REPROVA.** Não é zelo: é o que separa "não há ocorrência" de
"não procurei ali". Uma varredura sem esse controle mede o próprio ALCANCE, e
`expect(infratores).toEqual([])` sozinho não prova nada. Vale para guarda nova,
para predicado que você mexeu e para qualquer asserção sobre "não existe
nenhum". **O rol das ocorrências em que isso já mordeu está em
`docs/decisoes/guardas.md`** — abra ao escrever uma guarda ou mexer numa
isenção.

**A prova de que o procedimento funciona são os dois autotestes de `.scss`.**
Antes da migração do redesign, cada guarda recebeu o caso que ela deve pegar, e
o mutante correspondente foi rodado:

| guarda              | controle acrescentado                    | mutante que ele mata           |
| ------------------- | ---------------------------------------- | ------------------------------ |
| `spacing-grid.spec` | `padding: 11px` e `padding: 11px 18px`   | a varredura entender só `rem`  |
| `figure-face.spec`  | um `tabular-nums` solto, em duas grafias | o predicado não casar com nada |

O `spacing-grid` já tinha autoteste, mas **só em `rem`** — uma varredura cega a
`px` passaria por ele de olhos fechados. O `figure-face` não tinha autoteste
nenhum: o predicado vivia embutido num `filter` e foi extraído para
`declaraFaceAMao()` só para poder ser exercitado.

⚠️ **Sob os dois mutantes, os testes de AUSÊNCIA continuaram VERDES.** Foram só
os dois controles que caíram. Essa é a demonstração direta, e é por isso que o
procedimento acima é imperativo e não conselho.

### O que cada guarda cobra

- **`card-guard.ts`** — a AUSÊNCIA que seletor nenhum pega: alguém construir a
  própria caixa em vez de usar `<app-card>`. Roda sobre DOM renderizado, dentro
  do helper de render de cada spec.
- **`figure-guard.ts`** — `figurasSemIdioma` (dinheiro renderizado fora de
  qualquer slot de figura) e `figurasSobrescritas` (elemento com o posto cujo
  corpo foi decidido por regra de componente).
- **`figure-face.spec`** e **`spacing-grid.spec`** — leem `.scss` do DISCO:
  `tabular-nums` declarado fora do mixin, e espaçamento fora da grade de 4.
- **`estilo-em-scss.spec`** — nenhum componente declara `styles:` inline.
  Estilo inline no `.ts` é invisível para as duas varreduras acima; esta guarda
  é o que mantém a cobertura delas valendo para o app inteiro.
- **`icon-guard.ts`** — `aria-hidden` no ícone, e controle cujo conteúdo visível
  é só ícone precisa de nome próprio. ⚠️ `title` NÃO conta ali, de propósito:
  aceitá-lo faria a guarda passar no caso que ela existe para pegar.
- **`material.spec.ts`** — `backdrop-filter` fora do material e `.subnav`
  estilizada fora do mixin.

**A varredura começa em `src/`, não em `src/app/`** — a regra do `styles.scss`
da raiz fica fora se você começar do lugar errado.

### AS ISENÇÕES SÃO ESTRUTURAIS, NUNCA NOMINAIS

⚠️ **Esta é a distinção que define a guarda.** Uma isenção estrutural responde
_por que este elemento não é acusável_ — uma propriedade verificável dele. Uma
isenção NOMINAL responde _porque tem o nome certo_, e é a única que um autor
pode conceder a si mesmo escrevendo duas letras.

`card-guard` tinha uma nominal: isentava qualquer classe começada em `ui-`.
**Foi removida**, e o preço dela foi medido: `.ui-empty` desenhava borda
tracejada, raio, `--surface-card` e acolchoamento MAIOR que o do `<app-card>` —
um segundo cartão, em **dez telas**, num ponto cego perfeito (no spec de cada
uma das dez ele caía na isenção de "mora em outro componente"; no spec dele
próprio, na do prefixo). Hoje é o tom `empty` do cartão.

As isenções que ficaram, cada uma com a razão que a sustenta:

0. **Controle de formulário, incluindo `<fieldset>` e `<label>` que envolve um
   controle.** `INPUT`/`SELECT`/`TEXTAREA`/`BUTTON` têm fundo, borda e raio por
   natureza; `FIELDSET` porque a borda dele é o PADRÃO DO NAVEGADOR, não escolha
   de quem escreveu; e o `<label>` porque clicá-lo seleciona o controle que ele
   contém — é o widget desenhado em volta em vez de dentro. **A verificação é
   estrutural**: o `<label>` precisa CONTER um controle, e há teste exigindo que
   um `<label>` SOLTO continue sendo acusado.
1. **Elemento dentro de OUTRO componente** — cada spec responde pelo próprio
   DOM; sem isto, o spec de uma tela acusaria o cartão do `<app-modal>` que ela
   apenas usa. ⚠️ **A pergunta é do ENCAPSULAMENTO, não do nome da tag**:
   conteúdo PROJETADO carrega o `_ngcontent-*` de quem o ESCREVEU, então a
   isenção compara esse atributo com o `_nghost-*` da raiz do fixture. Subir
   procurando ancestral com hífen isentava conteúdo projetado — e como o app usa
   `<app-card>` para tudo, quase todo conteúdo de tela é projetado.
   ⚠️ O atributo só existe quando o componente TEM estilo; sem `.scss` vale a
   heurística antiga, o que é seguro porque sem estilo próprio não há superfície
   própria a acusar.
2. **`role` de `alert`, `status` ou `note`** — caixa de recado não é superfície.
   O aviso vermelho do resgate irreversível é o caso concreto.
3. **PÍLULA NÃO É SUPERFÍCIE**, e o discriminador é o RAIO: `--radius-pill`
   (999px) ou `50%` é geometria de rótulo, e nenhum cartão deste app usa raio de
   pílula. Trocar o raio para o de cartão devolve o elemento à varredura — é
   isso que separa esta isenção da que isentava por nome de classe.

⚠️ **SUPERFÍCIE COM `padding: 0` É INVISÍVEL PARA A GUARDA, e isso é DECISÃO.**
O predicado exige `padding && border-radius` justamente para separar superfície
de pílula: superfície tem conteúdo dentro e precisa de respiro; rótulo, barra de
progresso e `skeleton` não têm. Tirar a exigência trocaria um falso negativo que
não se encontrou na prática por falsos positivos garantidos. O `is-flush`, que é
esse caso no app, **tem** a regra e continua sendo cartão.

### A SUPERFÍCIE É UMA SÓ, e o acolchoamento é inalcançável de fora

O cartão é o `<app-card>`, e **isso é garantia estrutural, medida**: um pai que
escreve `.ui-card { padding: 99px }` ou `app-card .ui-card { … }` não alcança
nada (computa `''`), porque o atributo de encapsulamento não casa com seletor de
fora. Só `app-card { padding }` pega — e isso é acolchoamento EM VOLTA do
cartão, propriedade de outro elemento.

**Realce é do cartão, não da tela.** Quem precisar de um cartão diferente pede
um `tone`, não refaz a caixa — refazer a caixa é literalmente o que criou o
segundo cartão que a guarda existe para impedir.

⚠️ **`card.component` tem spec próprio porque `.ui-card` não era varrido por
guarda nenhuma**: nos specs das telas ele é isento por construção, então a única
superfície que PODE ter fundo, raio e acolchoamento era a única que ninguém
olhava. O spec afirma o contrato — três tons excludentes, `flush` sem tirar a
caixa, `empty` tracejado.

### A grade de 4, e o que a varredura de espaçamento não vê

`spacing-grid.spec` recusa espaçamento fora da grade, com **três isenções que
não são espaçamento**, comentadas no código: `-1px` (recorte do
`visually-hidden`), `≤2px` (espessura de fio) e o que está dentro de `calc()`.

⚠️ **A varredura enxerga `px` e `rem`, e mais nada.** Os dois valores fora da
grade que sobram na tela não são nossos: o `calc()` do fio (isenção declarada) e
a **margem padrão do NAVEGADOR no `<ul>`**. Zerar espaçamento de agente de
usuário é decisão de sistema, não conserto, e não foi feita.

### O QUE AS GUARDAS NÃO ALCANÇAM — quatro limites conhecidos

1. ⚠️ **Guarda verde vale sobre os componentes que a LIGAM.** A pergunta certa
   não é "tem spec irmão", é **"é renderizado sob guarda"** — as duas divergem
   nos dois sentidos. Houve um levantamento em que 10 de 54 telas estavam
   efetivamente guardadas e o verde foi lido como verde sobre o app.
2. ⚠️ **A guarda só vê o que o FIXTURE desenha.** Duas faces faltando foram
   achadas pela varredura da PRODUÇÃO, não pelo spec, porque o fixture nunca
   mandava os dados que as renderizavam. **Guarda ligada não substitui a passada
   de tela com dado real; ela transforma o que a tela achou em regressão que não
   volta.**
3. ⚠️ **`figure-face` não alcança o defeito mais provável.** Ela recusa o idioma
   escrito ERRADO; o que a produção mostrou foram slots que não escreviam idioma
   NENHUM — dinheiro sem classe e sem regra não deixa rastro em fonte nenhuma.
   Quem pega essa classe é a varredura de tela por nó de texto, e ela não roda em
   CI.
4. ⚠️ **Nenhuma guarda mede LARGURA de linha nem vão entre rótulo e valor.**
   Ver abaixo — é decisão, não omissão.

### LARGURA DE LINHA NÃO VIRA GUARDA, e a razão é medida

**1. O jsdom não faz layout.** `getBoundingClientRect()` devolve **0** para
container e filhos. O que ele devolve é a DECLARAÇÃO ecoada: dá para ler o que
foi declarado, nunca o que foi renderizado.

**2. Um predicado sobre o `.scss` não consegue decidir.** A varredura acha 20
regras com `space-between` e 19 sem `max-width` no mesmo bloco — e a maioria
está CERTA, porque o limite vem de um ancestral, muitas vezes em OUTRO arquivo.
**Boundedness é propriedade de layout herdada de ancestral que o componente não
escreve**, então o predicado acusaria três regras corretas de cada cinco. Guarda
que grita lobo é guarda que alguém silencia, e silenciada é pior que
inexistente.

**O que existe no lugar:** `tools/varredura-de-largura.js`, para colar no
console com a tela aberta em janela larga e com dado, e o item 3 do checklist da
passada.

⚠️ **O caminho para virar CI existe e tem preço nomeado:** rodar os componentes
num navegador de verdade (Vitest em modo browser, ou Playwright), com viewport
largo forçado e conteúdo realista. O custo é infraestrutura que este projeto não
tem. **Decisão em aberto, não recusada.**

### Dívidas declaradas

- **DECISÃO EM ABERTO — dinheiro dentro de FRASE.** `1/12 · plano de
R$ 1.200,00` sai em Archivo ao lado da célula de valor em Plex. Aplicar a face
  ali renderiza só os dígitos em Plex, que é o comportamento desejado da pilha,
  mas muda uma dúzia de frases pelo app. É decisão de escala, não conserto.
- **DECISÃO EM ABERTO — data.** A coluna `Venc.` de Lançamentos está em Archivo
  e o ANO do seletor de mês está em Plex. Data não é quantidade medida, mas as
  duas hoje divergem.
- ⚠️ **A sigla de iniciais existe em TRÊS implementações divergentes.**
  `transactions.component.ts` tem o predicado completo (descarta palavra de uma
  letra e guarda ordinal `º°ª`); `shell.component.ts` filtra só por tamanho; e
  `iniciaisDe`, em `settings.component.ts`, não filtra nada. Só a primeira foi
  medida contra dado real. Não unificadas.

## As passadas de validação com dado real

Guarda verde quer dizer "não achei o que sei procurar". **Nenhuma das guardas
mede largura de linha nem vão entre rótulo e valor** — foi por isso que oito
rodadas verdes seguidas não pegaram os dois defeitos que a primeira passada com
dado real achou em minutos. A passada não é opcional depois de uma rodada de
tela.

**O registro completo está em `docs/decisoes/passadas.md`** — alturas de card,
larguras de coluna, razões entre colunas, os defeitos com a história de como
foram achados e o que cada passada apagou do banco. **Abra antes de repetir uma
passada**, ou antes de medir um layout, para saber se ele já foi medido.

### O CHECKLIST DA PASSADA COM DADO REAL

Ela não é opcional depois de uma rodada de tela, e o que ela cobre é
exatamente o que guarda nenhuma cobre:

1. **Janela LARGA** (≥1600px) — os dois defeitos são invisíveis no estreito.
2. **Com dado**, e de preferência com o caso incômodo (parcelamento longo,
   mais de uma classe de ativo, prejuízo em mais de um eixo).
3. Rodar `tools/varredura-de-largura.js` e zerar o que ela achar.
4. **Janela estreita** — empilhamento, barra inferior, alvo de toque.
5. **Os dois temas.**
6. Conferir postos e face do número no DOM (`getComputedStyle`), não a olho.

⚠️ **O item 4 usa IFRAME, não `resize_window`.** O `resize_window` é INSTÁVEL —
pegou numa rodada e não pegou na seguinte. O caminho confiável é **iframe com
viewport próprio**: media query dentro de iframe responde à largura DELE, não à
da janela, e um `<iframe src="/rota">` de 390px dá `innerWidth` 386 com as media
queries disparando certo.

⚠️ E o item 1 ganhou um irmão: **medir largura POR ELEMENTO**, não só
`scrollWidth`. O estouro do `.month-nav` não produzia rolagem porque um
ancestral o continha — `scrollWidth` dava zero sobre um controle cortado pela
borda.

### As regras que as passadas deixaram

- **A regra de alvo tem DUAS metades**: `pointer: coarse` **e** `below($bp-md)`.
  Escrever só a primeira deixa o alvo em 32px num desktop estreito, que é
  justamente a largura que dá para conferir. Ver "Navegação e toque".
- **Cor de dado sai de `var(--class-*)`, nunca de hex literal no `.ts`.** Hex
  congelado em TypeScript fica fora de toda varredura de `.scss` e não troca com
  o tema. Há teste, e o mutante que devolve um hex derruba.
- **Numa lista escrita em prosa, o separador não pode aparecer DENTRO do item.**
  Rótulos com vírgula interna fazem o leitor contar cinco bases onde há três.
- **A sigla sai de PALAVRAS, descartando as de uma letra** — `º` é letra em
  Unicode, e o predicado antigo transformava "13º e férias" em `ºE`. Há teste
  por caso.
- **O teto do instrumento de largura é 450px de vão**, e ele tem três falsos
  positivos conhecidos, documentados dentro dele: cabeçalho de página, cabeçalho
  de `<app-card>` e linha já limitada em `34rem`.

### Duas decisões que NÃO devem voltar como omissão

- **`orderedMonths` põe a fatura CORRENTE em primeiro, de propósito.** A faixa
  de meses de Faturas parece fora de ordem (Set/26, Fev/27, Jan/27, Dez…) e não
  está. Tem docblock. Eu quase a "consertei" numa passada.
- **NÃO EXISTE CLASSE `FII`.** As quatro são `ACAO`, `BDR`, `CRIPTO`,
  `RENDA_FIXA`. O protótipo desenha "Ações, Renda fixa, FIIs, Cripto" e a
  terceira não existe no modelo — quem for portar a legenda dele vai tentar
  criar.

### O que continua ABERTO

- **Falta o estreito em Ajustes** (item 4 do checklist). Feito em Início,
  Lançamentos, Fiscal e Faturas.
- **Os dois temas (item 5) só foram conferidos em Ajustes.**

### A conta no banco, em uma linha

Até 02/09/2026, `DELETE /users/me` respondia 404, e por isso toda passada
contra a produção deixava um usuário órfão com as 17 categorias padrão que a
API recusa excluir com 409: **quatro órfãos** (`id` 8, 9, 10 e 11). A massa de
cada passada foi apagada; o detalhe do que saiu em cada uma está no arquivo.

✅ **A ROTA PASSOU A EXISTIR, medida em 10/09/2026** — exige a senha atual e o
e-mail da conta digitado, e devolve o inventário do que apagou. Passada nova
contra a produção não precisa mais deixar órfão, e os quatro antigos passaram a
ser apagáveis. **E desde 11/09/2026 dá para fazer isso pelo app**, em
Ajustes › Excluir a conta — não é mais preciso montar a requisição à mão.

⚠️ **Isso não revoga a preferência por massa LOCAL.** As passadas de 03/09 e
10/09 rodaram contra Postgres em container justamente porque o preço não era só
o órfão: é medir contra um banco de produção. O que mudou é que o acidente
deixou de ser permanente.

## A PASSADA DE 03/09/2026 — as seis telas com massa, e o que ela devolveu

Massa espelhando `design/telas/`: 4 contas mais cartão com limite, 18 lançamentos em
agosto e setembro, compras parceladas no cartão, 4 posições, CDB indexado, uma venda em
julho e série a mercado de 8 meses. **Rodou contra Postgres em container** — nenhum
usuário órfão em produção, ao contrário das passadas de 01 e 02/09.

### ⚠️ REGRESSÃO: eu desequilibrei a Início, contra número medido

| quando                                 | esquerda | direita | razão |
| -------------------------------------- | -------- | ------- | ----- |
| 02/09, sem "Para onde foi"             | 567      | 457     | 1,24  |
| 03/09, com ele e com a barra de limite | **1286** | **432** | 2,98  |
| só o card de fatura em duas colunas    | 1146     | 432     | 2,65  |
| + "Para onde foi" para a direita       | **718**  | **860** | 1,20  |

**As duas mudanças foram necessárias, e a medição é o que mostra isso**: o card de fatura
em duas colunas tirou 140px (527 → 387) e deixou a razão em 2,65 — melhor e ainda longe.
Só com o "Para onde foi" na outra coluna ela voltou a 1,20, que é melhor que a de 02/09.

⚠️ **A decisão de 02/09 NÃO foi desfeita.** A fatura continua na coluna do saldo, pela
razão medida na época. O que mudou de coluna foi o bloco que **não existia** quando ela
foi tomada — e a vizinhança nova é semântica antes de ser de layout: "Este mês" dá
receitas, despesas e saldo, e "Para onde foi" DECOMPÕE a despesa dele. Eram o total e a
sua abertura em colunas opostas.

Há teste de ordem de DOM e de composição das colunas. O mutante que devolve o
"Para onde foi" para a esquerda derruba dois.

### O card de fatura: seis blocos empilhados, e o problema era de COMPOSIÇÃO

Ele tinha fatura → dívida → comparação → o que a dívida não contou → barra → estouro →
"a barra conta também N compras". Cada frase foi decidida com razão própria; o efeito
somado não foi — 527px, o card mais alto da Início, mais alto que o do saldo, que é a
tese da tela.

**NENHUMA frase saiu.** A estrutura passou a ser a mesma do `.duas` do patrimônio total:
**números à esquerda, prosa à direita**. Mesmo ponto de quebra (52rem), mesmo
`align-items: start`.

⚠️ **Uma palavra mudou, e mudar era obrigatório**: a nota da barra dizia "que a dívida
ACIMA deixa de fora". Com as duas colunas ela deixou de estar acima, e referência de
posição que mente é defeito novo. O advérbio saiu; a frase continua inteira. Há teste.

### ⚠️ "Ver o cartãoVer faturas" — defeito PRÉ-EXISTENTE que a coluna estreita revelou

Os dois links saíam colados, sem espaço. **A mesma aninhagem está em produção** (conferido
em `git show HEAD`): o Angular compila com `preserveWhitespaces: false` e come o espaço
entre o `}` que fecha o `@switch` e o `<a>` seguinte. Em coluna larga eles caíam em linhas
diferentes e ninguém via.

O conserto é de ESPAÇAMENTO, não de texto — acrescentar um "·" mudaria a frase. E é
`last-of-type`, não `last-child`: o Angular deixa nós de comentário entre os blocos de
controle, e o último `<a>` quase nunca é o último filho. O teste lê o SCSS, que é o
precedente da casa (`figure-face.spec.ts`) para regra que nenhum DOM de teste exercita.

### A contradição de Investimentos, e por que o default NÃO mudou

O bloco do patrimônio mostrava "Ganho em agosto" — que só existe na série a MERCADO — e o
bloco de evolução, logo abaixo, abria a CUSTO dizendo "Nenhum mês gravado ainda". As duas
frases verdadeiras, lidas como conflito.

⚠️ **A saída NÃO foi abrir a série na base que o topo usa.** A série a custo é a que
SEMPRE existe — é reconstruível do ledger —, enquanto a de mercado depende do provedor e
pode ser curta ou vazia. Abrir na de mercado esconderia a série completa de quem tem
cotação e mostraria gráfico vazio para quem não reconstruiu. **O que faltava não era o
default: era a frase dizer de que base ela fala.**

As duas pontas foram corrigidas, e nenhuma move um default:

- o vazio **nomeia a própria base** e aponta a outra quando ela tem meses, usando o
  `monthsByBasis` que já estava carregado (as duas séries são pedidas a cada `load()`
  justamente para que uma explique a outra);
- o carimbo do ganho diz **"· a mercado"**.

Medido na tela: _"Nenhum mês gravado ainda **na série a custo**. […] A série **a mercado**
já tem 8 meses — é dela que sai o ganho do mês mostrado acima."_

### Ajustes em duas colunas: a pilha não era decisão, era o default

Numa página de 1680px os cinco cards ficavam numa pilha de 672px, com **1008px vazios à
direita**. Não havia nada registrado escolhendo isso — o `.stack` era `flex-direction:
column` com `max-width: 42rem`, e o teto ficou onde sempre quis estar: na COLUNA, limitando
comprimento de linha, não a largura da página.

**A divisão é SEMÂNTICA, e é a do protótipo**: à esquerda quem você é e o que você
catalogou (Dados da conta, Cadastros); à direita onde está o dinheiro e o que encerra a
sessão (Contas e cartões, Sessão, Sobre). Dividir por altura daria colunas mais parelhas e
agrupamento sem sentido. Medido: **520 × 709**, duas colunas de 646px.

### ⚠️ RECUSADA POR EXTENSÃO: a variação por posição ("+9,2%")

O protótipo mostra a variação percentual em cada linha de Posições, ao lado do valor. Ela
**não entra**: é RENTABILIDADE, e rentabilidade por posição é cálculo financeiro que
ninguém apurou.

⚠️ **NÃO CONFUNDIR COM O YIELD ON COST, que EXISTE nesta mesma tela desde
09/09/2026.** Aquele é `proventos / custo` — dois fatos de ledger, sem cotação e sem troca
de base —, e esta recusa não o alcança. A tabela dos quatro eixos está em "YIELD ON COST NÃO
É A VARIAÇÃO POR POSIÇÃO", que é entrada própria justamente porque a confusão é quase certa.

⚠️ **A referência ao "+1,9%" do patrimônio total, que ficava aqui, CAIU em
09/09/2026** — aquela recusa foi revogada porque a API passou a apurar a taxa do
mês, e a tela hoje renderiza a dela. Deixar o ponteiro apontando para um
argumento revogado faria esta recusa parecer revogada junto, que é o oposto do
que aconteceu: **o que mudou lá foi QUEM CALCULA, não se o front pode calcular.**
Enquanto não houver `percent` por posição vindo da API, esta continua de pé — e
os três motivos abaixo são exatamente por que uma taxa por linha é mais difícil
que a do mês, não menos.

Registrado aqui com nome próprio para **não voltar como omissão** — alguém portando a
tabela do protótipo vai encontrar a coluna vazia e supor esquecimento. Os três motivos:

1. **Os vazamentos contaminam a razão do mesmo jeito.** Provento não é modelado como saída;
   numa posição que pagou dividendo, `valor / custo − 1` sai menor exatamente pelo valor do
   provento. Numa carteira brasileira isso é quase toda linha.
2. **A porcentagem esconde o viés pior que o valor absoluto.** "R$ 927,90" se compara com
   os dividendos recebidos; "+8,4%" não se compara com nada — parece exato e não é.
3. **O denominador não é um só.** A posição pode ter entrado a preço num mês e a custo em
   outro; "variação" sobre base que mudou é a mesma valorização fabricada que as quatro
   recusas do ganho mensal existem para impedir.

**O que a coluna mostra hoje é o que dá para afirmar**: "Valor hoje" com a DATA da cotação
usada. Se a pergunta apertar, o passo barato é o mesmo do ganho acumulado — um valor
absoluto por posição, recusando quando a base mudou —, nunca uma porcentagem solta.

## Testes

**Feature de tela exige pelo menos um teste que leia o DOM RENDERIZADO.** Não
é preferência de estilo: é a única barreira contra o modo de falha que já
aconteceu aqui.

Na rodada da decisão de corretora (23/08/2026), um bloco inteiro do template
não chegou ao arquivo — o script de edição abortou antes de gravar. O
resultado: **build verde**, porque os métodos existiam no componente e
TypeScript não sabe se o template os usa; e **três dos quatro testes novos
passando**, porque chamavam os métodos direto. O único que pegou foi o que
procurava o texto na tela.

Método existir não prova que a tela usa. Signal existir não prova que a tela
mostra. O que prova é ler o `textContent` depois de `detectChanges()`, ou
consultar o elemento renderizado — como já fazem `transactions.component.spec`,
`import.component.spec` e `patrimony-series.component.spec`.

Testar o componente só pela classe cobre a lógica e deixa passar a tela em
branco.

### O TETO DE TEMPO DA SUÍTE — 20s, e o intermitente que ele fecha (04/09/2026)

Em 03/09 `monthly-report.component.spec > separa o que é para pagar` caiu **uma
vez** e passou nas três execuções seguintes, sem nenhuma mudança de código.
Investigado com **50 execuções completas da suíte**: não reproduziu, todas
verdes. O que reproduziu foi a CAUSA, por sonda:

| medição                         | valor      |
| ------------------------------- | ---------- |
| teto padrão do vitest           | **5000ms** |
| o teste, com a máquina ociosa   | **1997ms** |
| o teste, na execução que falhou | **6132ms** |

⚠️ **NÃO ERA LÓGICA, NEM RELÓGIO, NEM ESTADO ENTRE SPECS.** Era um ORÇAMENTO DE
RELÓGIO DE PAREDE aplicado a um teste cujo custo é dominado por COMPILAÇÃO — ele
é o primeiro `it` de um arquivo pesado, então paga o JIT do componente. Tempo de
máquina não é a propriedade que aquele teste afirma.

⚠️ **O número aparece ACIMA de 5000 em vez de fixado nele porque o teste é
SÍNCRONO.** O vitest não tem como abortá-lo no meio: ele mede o tempo real e
reprova depois. Foi esse detalhe que me fez descartar o timeout na primeira
leitura — 6132ms não parece um teto de 5000ms, e é.

⚠️ **`--isolate` É `false` POR PADRÃO no runner do Angular** ("to align with the
Karma/Jasmine experience"). Os arquivos dividem worker, a distribuição muda a
cada rodada, e é isso que torna o cruzamento do teto INTERMITENTE em vez de
constante. Vale como contexto para qualquer outro flake desta suíte.

**O conserto é da causa:** `testTimeout: 20_000` em `vitest-base.config.ts`,
apontado pelo `runnerConfig` do `angular.json`.

⚠️ **`vi.setConfig({ testTimeout })` NO `test-setup.ts` NÃO FUNCIONA — medido.**
É o caminho óbvio (o relógio mora lá), e duas sondas de 6s em arquivos
diferentes continuaram estourando com "Test timed out in 5000ms": o topo do
setup é avaliado FORA do contexto de um teste, e com `isolate: false` uma vez
por worker. A nota está no próprio `test-setup.ts` para o próximo não repetir a
tentativa.

Há guarda em `test-setup.spec.ts`, irmã da do relógio e pelo mesmo motivo — a
regra mora em CONFIGURAÇÃO, e configuração some sem deixar rastro em código. Os
dois mutantes foram rodados e matam: tirar o `runnerConfig` do `angular.json`
derruba um teste, e devolver o teto a 5000 derruba o outro.

### O RELÓGIO DA SUÍTE É FIXO — 15/08/2026 ao meio-dia local

Em 01/09/2026 quatro testes de `transactions.component.spec` amanheceram
vermelhos sem uma linha de código ter mudado. **Não era fixture congelada numa
redação antiga — o defeito conhecido desta base —, era fixture congelada num
CALENDÁRIO:**

- o componente cai em `currentMonth()` quando a URL não traz `?month=`;
- o spec nunca põe `?month=` e escreve `2026-08` como "o mês da tela" e
  `2026-09`/`2026-10` como "outro mês";
- enquanto a máquina esteve em agosto de 2026, a suíte concordou.

Os quatro contam a mesma história em quatro vozes: o que devia ficar mudo
falava, o que devia falar no plural falou no singular, o teste pelo negativo
virou positivo, e o que dependia do botão daquele bloco estourou com
`undefined`.

⚠️ **O ESTRAGO NÃO É O DIA EM QUE ELES CAEM.** É o que vem depois: falha
pré-existente vira ruído de fundo, e "já estava vermelho" é exatamente como uma
regressão de verdade passa despercebida.

O congelamento é GLOBAL (`src/test-setup.ts`, ligado por
`angular.json > test.options.setupFiles`) e não spec a spec, porque a varredura
achou **20 specs citando `2026-08` e DEZ fontes lendo `new Date()`**, com
**zero** specs congelando o relógio. Só quatro quebraram naquele dia — os outros
não são imunes, são sortudos.

Três detalhes que custaram para descobrir e não devem ser desfeitos:

1. **O congelamento é no TOPO do módulo, não dentro de `beforeAll`.** Com o
   hook, `transaction-form.component.spec` quebrou: ele calcula
   `const HOJE = new Date()…` no topo do próprio módulo, que roda na
   IMPORTAÇÃO — antes de qualquer hook. O spec via 01/09 e o componente via
   15/08, o vencimento sugerido caía fora do mês e o formulário parava de
   submeter. `setupFiles` são avaliados antes do grafo de módulos de teste.
2. **Só `Date` é falsificado** (`toFake: ['Date']`). Falsificar `setTimeout`
   penduraria a suíte — o Angular depende dele.
3. **`shouldAdvanceTime: true`, e por isso a guarda afere o DIA e não o
   milissegundo.** O relógio PARTE do ponto e anda com o tempo real; medido, a
   deriva foi de 80ms numa rodada. Travar o milissegundo tornaria a guarda
   flocada por construção.

A data é meio de mês para não esbarrar em virada, e MEIO-DIA porque
`new Date('2026-08-15')` é meia-noite UTC — que em UTC-3 vira 14/08, a mesma
classe de defeito com outra roupa.

**`src/test-setup.spec.ts` é a guarda**, e ela existe porque o congelamento vive
em CONFIGURAÇÃO: apagar a linha do `angular.json` não deixaria rastro em código
nenhum. Confirmado por mutação — removido o `setupFiles`, quatro testes caem.

**`computed` sobre `FormControl` calcula uma vez e nunca mais**, e essa
armadilha já mordeu duas vezes. `FormControl` não é signal: um `computed` que
lê `.value` congela no estado inicial. Em Ajustes › Contas isso tornava
**impossível criar um cartão de crédito** — escolher o tipo não revelava
fechamento e vencimento (o bloco do template existia, a condição era
eternamente falsa) e os dois dias também não iam no payload, então a API
recusava com 400 exigindo campos que a tela não oferecia. Sem cartão, faturas,
compra parcelada e estorno ficavam inalcançáveis. A forma certa é
`toSignal(controle.valueChanges, { initialValue })`, como no formulário de
lançamento. Build verde, lógica correta, tela morta — de novo só o teste que
lê o DOM pega.

## DÍVIDA NOMEADA: `maskDecimalBR` não sabe sinal nem escala fina

**Esta é dívida do FRONT, não da API**, e por isso não está na lista abaixo. Ela fica aqui
com nome próprio porque tem duas propriedades que a tornam perigosa: os defeitos são
SILENCIOSOS, e a função roda **a cada tecla em todo campo de valor do app** — conta,
orçamento, transação, operação, renda fixa, importação.

Achada em 02/09/2026 ao medir o round trip do campo "Dívida inicial" do cartão. Há testes de
CARACTERIZAÇÃO em `decimal-input.spec.ts` que afirmam o comportamento errado: a correção
futura vai derrubá-los, que é o objetivo.

### O que quebra hoje

**1. O sinal negativo é DESCARTADO.** `maskDecimalBR` reduz a parte inteira a dígitos
(`replace(/\D/g, '')`), e o menos não é dígito. `toDisplayDecimal("-80.00")` devolve `"80"`.

> **Atinge CHEQUE ESPECIAL.** Abrir a edição de uma conta corrente com saldo inicial de
> −R$ 80,00 mostra "80" no campo, e salvar sem tocar nele grava +80: a conta salta 160 reais
> e nada acusa. O caminho é estreito (o saldo inicial só é editável enquanto a conta não tem
> lançamento), mas é exatamente o momento em que a pessoa está corrigindo o cadastro.

**2. Abaixo de um centavo, o valor muda de grandeza.** `decimalDot` só reconhece como
decimal um ponto com UMA ou DUAS casas depois; `"0.0035"` não passa no teste, os pontos são
removidos como se fossem milhar e o resultado é `"00.035"` — dez vezes o valor.

> **Atinge CRIPTO**, que é a única escala 8 do sistema (`quantity` de operação). Uma
> quantidade de 0,0035 BTC exibida como 00.035 e salva assim multiplica a posição por dez,
> e daí em diante o preço médio, a custódia e a apuração de IR saem do número errado.

### Por que não foi corrigido de carona

As duas exigem dar ao `maskDecimalBR` um conceito de SINAL e um de ESCALA, e ele é chamado
em toda digitação de todo campo de valor. Um erro ali não fica contido no campo que motivou
a mudança: ele vaza para importação da B3, para renda fixa e para operação, que são os três
caminhos onde o número errado vira dado gravado.

**O cartão NÃO é atingido pelo (1)**, e a razão não é sorte: ali o campo é "Dívida inicial",
e a inversão de sinal acontece numa fronteira explícita (`toApiBalance`/`toFormBalance`), com
o positivo na tela sendo o significado certo.

**O que JÁ foi corrigido e não faz parte desta dívida**: `toApiDecimal` não reconhecia ponto
em posição de milhar e devolvia `"2.000"` como dois — editar uma conta de R$ 2.000,00 e
salvar sem tocar no campo gravava R$ 2,00. Aquilo era ponta de ESCRITA e a regra já existia
no `maskDecimalBR`; estas duas são o miolo da máscara.

### O que fazer quando for a hora

Uma rodada própria, com o `decimal-input.spec.ts` inteiro como rede: ele já cobre máscara,
cursor, ida e volta e os dois casos quebrados. A ordem que faz sentido é sinal primeiro (é
menor e tem caso real de uso), escala depois. E medir contra a API real com cripto, porque
escala 8 é onde o `trimDecimalZeros` e a máscara se encontram.

## Provento no formulário de operação (08/09/2026)

Dividendo e JCP passaram a creditar uma conta de caixa — a API os recusava com 400 até o
bloco do provento, no `aloca-api`. Do lado da tela isso são três coisas: o campo de conta
aparece, uma segunda data aparece, e **o rótulo da primeira data muda**.

### ⚠️ O RÓTULO É A ÚNICA DEFESA CONTRA UM ERRO QUE NADA DENUNCIA

Em provento, `operationDate` deixou de ser "a data em que aconteceu" e passou a ser a
**DATA-EX** — o dia em que o papel passou a ser negociado sem direito ao provento, que é
quando o preço cai. A data em que o dinheiro entrou é o campo NOVO, `paymentDate`.

**A forma do campo é idêntica nos dois casos**: mesma string de data, mesmo
`<input type="date">`, mesmo validador, mesma posição no formulário. Um formulário que
continuasse dizendo "Data em que aconteceu" colheria a data de PAGAMENTO no campo da
data-ex — e nada falharia: sem 400, sem campo vermelho, sem teste quebrado. O efeito
aparece três telas adiante, no rendimento do mês, que passa a descontar o provento num mês
em que a queda de preço não aconteceu, e sai MAIOR do que foi. É exatamente o erro que a
ponte do provento existe para consertar.

Por isso o rótulo mora numa TABELA (`OPERATION_DATES`, ao lado de `OPERATION_FIELDS`) e
não escrito no template: são DUAS telas que editam o mesmo campo — registrar e corrigir —,
e um rótulo escrito duas vezes é um rótulo que vai divergir. Divergir aqui significa uma
tela dizendo "data-ex" e a outra "data em que aconteceu" para o MESMO valor, com o
rendimento do mês dependendo de por qual delas a pessoa passou.

**Os testes são sobre o TEXTO RENDERIZADO**, não sobre a tabela: a tabela pode estar certa
e o template ignorá-la. Verificado por mutação — fixar o rótulo no template derruba 3
testes, e trocar "Data-ex" por "Data" na tabela derruba os mesmos 3.

### As duas datas, e a regra OPOSTA na correção

- **data-ex** conta no rendimento do mês (é nela que o preço cai);
- **data do pagamento** é quando o saldo da conta muda.

As duas podem cair em meses diferentes, e a tela diz isso — sem a frase, ver "rendeu em
julho" e "entrou em agosto" pareceria bug.

Na correção a regra se inverte em relação a compra e venda, e as duas telas dizem qual
vale: em compra, mover a data MOVE o dinheiro; em provento, corrigir a data-ex **não move
o crédito** — o dinheiro entrou no dia em que entrou. A data de pagamento do formulário de
correção vem da LINHA DE CAIXA (`cashMovement.paidAt`), nunca da operação: comparada
contra a data-ex, ela sairia no corpo em toda edição.

### `buildUpdatePayload` deixou de ser governado por `isTrade` na conta

A conta de caixa vale em compra, venda E provento. O trecho que a compara vinha DEPOIS do
`return` de `isTrade` — deixá-lo lá tornaria impossível criar, mover ou remover a ponte de
um dividendo pela tela, **em silêncio**: o campo apareceria e o corpo sairia sem ele.

### A pergunta da custódia segura a navegação

Provento cuja data-ex cai sobre custódia zero naquele par volta com `custodyHint` — uma
PERGUNTA, nunca um diagnóstico: a data-ex pode estar errada, ou o papel podia estar em
outra corretora, e as duas leituras dão o mesmo número.

Ela **segura a navegação** em vez de virar aviso na tela seguinte: é sobre o que a pessoa
acabou de digitar, e o momento de conferir é agora. A operação já está gravada — o que a
tela pede é conferência, não confirmação —, e por isso a saída tem dois botões e nenhum
"cancelar".

### ⚠️ Dois defeitos de texto achados MEDINDO A TELA, com os testes verdes

Nenhum dos dois apareceu na suíte, e o segundo foi introduzido pelo conserto do primeiro.

1. **"mudaram na transferência vinculada" sobre um provento.** O banner da correção tinha
   uma mensagem só, escrita quando toda linha vinculada era `TRANSFER`. Depois do bloco,
   ela contradizia o próprio formulário duas telas atrás, que ensina que "o provento entra
   como receita do mês, e não uma transferência entre contas". O tipo agora vem de
   `cashMovement.kind` — do payload, não de um `if` sobre o tipo da operação, que seria
   uma segunda fonte de verdade sobre a mesma coisa.
2. **"mudaram em a receita vinculada".** O conserto pôs o artigo dentro do valor
   interpolado, e a preposição da frase não combina com ele. Agora o valor é só o
   substantivo ("receita" / "transferência"), as duas palavras femininas, e o artigo é da
   frase. Há teste pelo negativo contra `em a `.

**A lição, que é a mesma da segunda passada com dado real:** suíte verde não é tela
conferida. Os dois defeitos estavam em texto que nenhum teste lia por inteiro, e os dois
foram vistos abrindo a tela.

## Lançamento recorrente — o front do Bloco 5 (10/09/2026)

Terceira aba de Lançamentos: `/lancamentos/recorrentes`. A regra mora aqui e não em
Ajustes porque ela **não é cadastro de apoio — ela PRODUZ lançamento**, e quem a cria está
no mesmo lugar em que lança. Como Faturas, ela carrega o `?month` sem usá-lo: quem vem de
julho volta para julho.

### ⚠️ AS TRÊS COISAS QUE A API DEIXOU PARA A TELA DECIDIR

#### 1. O resumo sem mês e o orçamento futuro — respostas DIFERENTES, e a medição decidiu

A API avisou que dois números mudaram. Na tela, eles não são o mesmo problema:

- **O salto de 1.500 para 19.500 NÃO CHEGA À TELA.** Medido em 10/09/2026: o único
  consumidor de `summary()` sem mês é o `allTimeSummary` da Início, e ele é um
  PREDICADO — serve ao cartão de primeiros passos para saber se a pessoa já lançou
  alguma vez, via `isEmptySummary`, que olha CONTAGEM. O valor nunca é exibido. A Início
  medida mostra "Para onde foi setembro de 2026 — R$ 1.620,00" e "Setembro: entradas e
  saídas do mês": **o recorte já responde**, e uma frase nova ali seria explicação de um
  número que não está na tela.
- **O orçamento de mês futuro PRECISA declarar.** Ali o recorte NÃO responde: o seletor
  diz "Março de 2027" e a barra ao lado diz "R$ 1.500,00 de R$ 2.000,00", que se lê como
  dinheiro já gasto. Mês futuro e mês corrente desenhavam igual. A tela passa a dizer, ao
  lado do seletor, que aquilo é gasto **previsto** — e **só quando o mês é futuro**, pela
  regra de sempre: frase que aparece sempre deixa de ser lida.

⚠️ **A ressalva da API (`doesNotAnswer`) NÃO fala do mês futuro, e o corte é deliberado.**
Ela chegou a falar, e foi visto medindo a tela: no mês corrente afirmava algo que não valia
para aquele mês, e no futuro repetia em nota de rodapé o aviso que já está em destaque.
`doesNotAnswer` diz o que a SOMA deixa de fora (vale em qualquer mês); que o mês ainda não
chegou é sobre o RECORTE, e quem sabe qual mês está na tela é a tela. A frase agora é
literalmente a MESMA do `byCategory` — há teste de contrato na API exigindo isso, porque
as duas cópias já divergiram em duas palavras na mesma sessão em que foram escritas.

#### 2. A regra suspensa, e a retomada explícita

Regra que parou de gerar em silêncio é o pior caso desta feature: **a falta de um
lançamento não chama atenção como a presença chamaria**. Três defesas, cada uma com teste:

- **um aviso no TOPO da tela**, antes de qualquer cartão, contando quantas pararam;
- **a suspensa sobe para o primeiro lugar** da lista;
- **a razão vem da API e é renderizada como veio** — ela nomeia a conta ou a categoria
  arquivada, e reescrevê-la aqui criaria uma segunda fonte de verdade sobre por que parou.

A retomada é um botão no cartão, nunca automática: voltar sozinha ao desarquivar faria
meses de ocorrências aparecerem de uma vez sem ninguém ter pedido.

⚠️ **A regra suspensa mostrava "Conta —" — defeito visto MEDINDO A TELA.** A conta que a
suspendeu está ARQUIVADA, e a lista padrão não a traz: justamente a regra que mais precisa
dizer de qual conta é ficava sem dizer. A tela passa a carregar conta e categoria com
`includeArchived`. Não afrouxa nada — quem oferece cadastro em formulário filtra o
arquivado por conta própria, aqui e nos serviços.

#### 3. A colisão de fatura, dita ANTES do envio

É a única recusa do bloco que acontece com o formulário aberto. A API responde 400 com a
razão escrita, e o `parseApiError` a levaria para o balde geral do formulário — legível,
mas longe do campo e só depois de apertar Salvar.

`card-start-day.ts` diz a mesma coisa enquanto a pessoa escolhe a data, **com a razão
junto**: "escolha um dia até 28" sem o porquê vira regra arbitrária, e regra arbitrária é a
que se tenta contornar. **Não é duplicar regra de negócio** — o 400 continua sendo a
garantia, e a frase dele é renderizada como veio se chegar. O que muda é o MOMENTO.

O limite mora numa constante e os testes derivam os casos DELA, nunca escrevendo `28`.

### O horizonte é dito na tela, e o NÚMERO vem do payload

"Lançamentos já criados até setembro de 2027. Os meses seguintes aparecem conforme o tempo
passa." Sem a segunda frase, quem não achar o aluguel daqui a dois anos conclui que a regra
acabou — quando ela só ainda não chegou lá.

⚠️ **A tela não escreve "12 meses".** O horizonte é PROVISÓRIO na API, com o critério
declarado lá; escrevê-lo aqui faria recalibrar do outro lado exigir deploy deste. Há teste
pelo negativo. Medido: a regra de conta diz "setembro de 2027" e a de CARTÃO diz "novembro
de 2026" — o horizonte curto do cartão aparece sozinho, sem a tela saber por quê.

### O que a edição diz antes de salvar

Duas frases, porque nenhuma das duas é dedutível: **o valor novo alcança os lançamentos
futuros ainda não pagos e os que vão nascer, e os pagos não mudam**; e **conta, tipo, passo
e início não se editam**, com o motivo ("a série ficaria com dois ritmos") e a saída
(encerrar e criar outra). Campo desabilitado convidaria a tentar; sumir sem dizer esconderia
a regra.

### O lançamento nascido de regra diz de onde veio

No painel de detalhe, discreto: "Moradia · de Aluguel". Discreto de propósito — a ocorrência
é um lançamento comum, e um selo pesado sugeriria que não se mexe nela, que é o oposto.

⚠️ **Regra ENCERRADA continua nomeada, no passado ("vinha de").** A linha sobrevive à
exclusão da regra com o vínculo intacto — a API carrega a regra com `withDeleted` para
isso —, e "vinha de" é a diferença entre um histórico legível e uma despesa órfã.

### A passada de medição (Chrome headless, contra a API local, 10/09/2026)

Sem dependência nova: Chrome headless por CDP, com o `WebSocket` global do Node. **Três
defeitos achados na tela, todos com a suíte verde** — o padrão que esta base já registrou
quatro vezes:

1. **"Conta —"** na regra suspensa (acima);
2. **prosa a 176 e a 151 caracteres por linha**, contra o teto de ~78 da base — achado
   pela varredura de largura do próprio projeto, que só funciona em janela larga e COM
   dado. O `.ui-alert` global não limita a linha, porque na maioria dos lugares ele vive
   em coluna estreita;
3. **vão de 1.100px entre a descrição e o valor** no cabeçalho do cartão, contra o teto de
   34rem que a base estabelece: `space-between` sem limite põe o nome de um lado e o número
   do outro, e o olho deixa de associar os dois.

Depois dos consertos, a varredura devolve **zero prosa** e um único vão — o
`ui-page-header`, que é o falso positivo documentado do próprio instrumento. Larguras
medidas: aviso 521px, cabeçalhos 544px, razão 521px.

⚠️ **Um falso positivo do MEU instrumento, para o próximo não perseguir:** o `innerText`
mostra "R$ 1.500,00de R$ 2.000,00" no orçamento. O espaço existe — é `margin-right` no
`<strong>` —, e o `innerText` não representa margem. Confira o CSS antes de "consertar".

**Verificado por mutação (6 delas, 6 quebras):** o aviso de suspensão sumir do topo derruba
1; a razão virar texto fixo derruba 1; a suspensa deixar de subir derruba 1; a recusa da
colisão sumir do formulário derruba 1; o aviso de mês futuro passar a aparecer sempre
derruba 1; e o horizonte sumir do cartão derruba 1.

### O que NÃO foi feito

- **Filtrar Lançamentos por regra.** "Ver lançamentos" leva à lista filtrada pela
  CATEGORIA, porque a API não tem `?recurrenceId=`. É aproximação, e está declarada.
- **Semanal e quinzenal**, que a API não tem — o formulário diz isso.
- **Marcar a origem na LINHA da lista**, e não só no detalhe: a linha já é densa, e o
  ganho não justificava mais um selo nela.

## Varredura de decimal cru na tela (09/09/2026)

Fechada primeiro no `aloca-api`, onde a mesma doença tinha nome: **o formato do CONTRATO
interpolado dentro de frase**. A API entrega decimal como STRING com ponto (`"8.00"`,
`"100.00"`, `"0.006434"`) — que é o formato certo entre máquinas e o errado dentro de uma
frase em português.

### As quatro ocorrências, e por que nenhuma tinha teste

| onde                             | saía                   | vira       |
| -------------------------------- | ---------------------- | ---------- |
| `patrimony-total.component.html` | `100.00%`              | `100%`     |
| `compound.component.html`        | `8.00%`                | `8%`       |
| `compound.component.html`        | `0.006434`             | `0,006434` |
| `import.component.ts`            | `O arquivo tem 2.4 MB` | `3,0 MB`   |

A primeira é a que mostra o tamanho do problema: ela ficava no MESMO card em que
`R$ 4.809,00` já usava vírgula, uma linha abaixo. Duas convenções no mesmo cartão, e
nenhum teste lia o texto.

**Todas foram achadas MEDINDO A TELA**, não varrendo — duas delas (`100.00%` e a
composição) nem apareceram no `grep` por `toFixed`, porque não passam por `toFixed`: são
interpolação direta de string da API.

### `formatDecimal`, e por que ele não é `formatMoney`

`decimal-format.ts` tinha `formatMoney` e `formatQuantity` — os dois casos que alguém
lembrava de formatar. Todo o resto ia cru. `formatDecimal(value, max, min)` fecha o
buraco, com o `DecimalPipe` (`| decimal`) para os templates.

**Ele NÃO acrescenta `%`**: o símbolo é da frase, e o percentual desta API vem em pontos
percentuais (`"8.00"` é 8%), então `style: 'percent'` do Intl mostraria 800%.

Ele apara zeros à direita como `formatQuantity` já fazia — daí `8%` e não `8,00%`. Onde a
precisão é o dado (`effectiveMonthlyRate`), o chamador pede as casas: `| decimal: 6`.

### A guarda, e o sinal que a torna precisa

Em `copy.spec.ts`, junto das outras famílias. Não dá para ver o TIPO de uma expressão com
regex; dá para reconhecer a FORMA do defeito: **acesso de propriedade direto ao modelo,
sem pipe e sem chamada, cujo ÚLTIMO segmento tem nome de decimal**. Pipe e chamada são
presumidos formatados — a mesma troca que a varredura de data do `aloca-api` faz.

Duas decisões que a lista de radicais não explica:

- **O radical casa só a FOLHA do caminho.** Casando o caminho inteiro,
  `data.initialPatrimonyComposition.answers` era acusado por causa de "Patrimony" — uma
  frase inteira tratada como número. Verificado por mutação.
- **Inteiros entram numa lista de exceção** (`installmentTotal`, `pricedPositions`, …):
  eles casam o radical e não têm casa decimal.

**O limite fica declarado**: um decimal que chegue à tela por um método do componente
(`valueOf(operation)`) passa batido. A guarda pega a forma comum, não todas.

### ⚠️ A guarda de plural estava NARROW e passava verde

`PROIBIDOS` já tinha `\(s\)` — e não pegava `(ões)` nem `(es)`. **Oito lugares** diziam
"posição(ões)" e "mês(es)", com a contagem na MESMA linha, em três telas. Uma delas estava
visível no card de patrimônio que eu estava medindo.

O `\w` antes do parêntese não é detalhe: a sufixação sempre gruda na palavra, e sem ele a
alternativa `a` casava `find((a) => …)` em dois arquivos de CÓDIGO. A varredura do
`aloca-api` não sofre disso porque lá só entra literal que parece FRASE (três palavras);
aqui o extrator aceita qualquer literal com espaço, e a diferença aparece.

### `containment.ts` fazia à mão o que o formatador faz

`toFixed(1).replace('.', ',')` dava o resultado certo **por acaso**: só funciona porque
abaixo de 1% não há separador de milhar para o `replace` estragar. Passou a usar
`formatDecimal`.

### Medido na tela (09/09/2026)

Chrome headless, contra a API local. Depois das correções, varrendo o texto renderizado da
tela de Investimentos + Projeção:

- **ponto como separador DECIMAL: nenhum**;
- ponto como separador de MILHAR: `4.851`, `100.535`, `60.000` — que é o certo;
- plural entre parênteses: nenhum;
- `Retorno anual: 8%`, `Equivalente mensal: 0,006434`, composição `100%`,
  `1 posição a preço de mercado`;
- e, com um CSV de 3,03 MB no seletor de arquivo: _"O arquivo tem **3,0 MB** e o limite é
  2 MB."_

Verificado por mutação (4 delas, 4 quebras): devolver o decimal cru ao template derruba 1;
devolver o `toFixed` do tamanho derruba 1; devolver um `mês(es)` derruba 1; e fazer o
radical casar o caminho inteiro derruba 2.

## Perfil e senha em Ajustes (10/09/2026)

O card "Dados da conta" dizia, desde 18/08/2026, que _"editar o perfil e trocar
a senha ainda não estão nesta tela"_. Era verdade quando foi escrito — as duas
rotas respondiam 404 — e virou **dívida com o backend pronto**. As duas existem
e agora têm tela. **O contrato foi medido rota a rota antes de qualquer linha
de tela ser escrita**, contra a API sobre Postgres em container; a lista de
recusas está em "Pendências de backend".

### ⚠️ TRÊS CAMPOS NÃO ENTRARAM, e cada ausência tem razão diferente

Alguém que abrir esta tela vai perguntar por eles, e a diferença entre as três
razões é o que decide se algum dia entram:

| campo          | por quê não                                                          |
| -------------- | -------------------------------------------------------------------- |
| `email`        | 400 `property email should not exist` — **a API recusa**             |
| `baseCurrency` | 400 idem, e com razão escrita: não é formatação, é a moeda do ledger |
| `timezone`     | ⚠️ **a API ACEITA — e nada no sistema o lê**                         |

O `timezone` é o interessante, porque é o único que passaria. Varrida a API, ele
não entra em competência, em fechamento de cartão nem em data nenhuma; no front
só aparece no `<dl>` desta tela. **Campo editável promete efeito, e este não tem
nenhum** — é a mesma régua que recusou o "3 sem uso" dos cadastros e o
"pagamento não agendado" de Faturas. Ele continua na tela como REGISTRO, em
leitura. Há teste pelo negativo, e o mutante que o oferece derruba 2.

#### ⚠️ `timezone` É CAMPO DE CONTRATO SEM CONSUMIDOR — e isso é maior que esta tela

A frase acima explica por que a tela não o oferece. Ela **não** é a coisa mais
importante a saber sobre ele, e esta subseção existe porque o próximo a mexer
nisso não vai ser alguém desenhando Ajustes: vai ser alguém implementando fuso.

O campo existe na entidade, na migração, no DTO com validação IANA de verdade, e
sai em toda resposta de `GET /users/me`. **Tudo isso é a aparência exata de um
recurso pronto** — e não existe uma linha em lugar nenhum, dos dois lados, que
LEIA o valor para decidir coisa alguma. A API formata e recorta data pelo que ela
decide internamente; o front formata em `pt-BR` com o fuso do NAVEGADOR.

O modo de falha é específico: quem for implementar fuso de verdade vai encontrar
o campo gravado, com o valor certo, validado, e concluir que basta consumi-lo —
quando a conta é o inverso. **Todo cálculo de data já foi decidido sem ele**, e
passar a respeitá-lo muda retroativamente em que MÊS um lançamento cai: é
competência, fechamento de cartão e apuração de IR mudando de resposta para
histórico que já existe. Não é ligar um campo, é uma migração de significado.

Duas consequências práticas enquanto isso não for decidido:

- **Ninguém deve "só ler" o `timezone` numa feature nova.** A primeira tela que o
  respeitar passa a divergir de todas as outras, que continuam no fuso do
  navegador — e o defeito é mudo, porque as duas datas são plausíveis.
- **O valor gravado não é confiável como intenção do usuário.** Ele nunca foi
  editável por tela nenhuma: o que está lá é o default de cadastro, não uma
  escolha. Tratá-lo como preferência seria afirmar uma decisão que ninguém tomou.

⚠️ **Não confundir com `baseCurrency`.** Os dois são campos de perfil sem
consumo real, e as ausências são de naturezas opostas: a moeda a API RECUSA
editar, com a razão escrita; o fuso ela ACEITA, em silêncio. O primeiro é uma
decisão tomada; o segundo é uma decisão que ninguém tomou ainda.

A moeda base é a única das três que ganhou frase própria na tela, porque é a
única cuja ausência parece esquecimento: o `<dl>` a exibe e não há como mudá-la.
A frase é a razão da API, não "não dá" — trocá-la não converteria nada, só faria
os mesmos números significarem outra coisa retroativamente.

### ⚠️ O TERCEIRO CAMPO DO DIÁLOGO DE SENHA NÃO É DA API, e é o que mais importa

`POST /auth/forgot-password` responde 404 e não há infraestrutura de e-mail no
projeto. **Uma senha nova digitada errada não tem caminho de volta por rota
nenhuma** — a conta fica inacessível. A confirmação ("Repita a senha nova") é
validação de TELA, sem ida ao servidor, e existe só para isso; a frase que a
justifica fica no diálogo, ANTES de salvar, porque depois já aconteceu.

É a inversão do padrão desta base: quase todo campo daqui existe porque a API
pede. Este existe porque a API **não** tem o que deveria.

⚠️ **O CAMPO SOBREVIVE À CHEGADA DO `forgot-password`; O ARGUMENTO, NÃO.** Os
dois não caem juntos, e a distinção é o ponto desta nota — quem ler só o campo
vai encontrar uma repetição de senha igual à de qualquer cadastro e não vai
entender por que ela está num diálogo que a API não pede.

- **Hoje** ele previne uma PERDA DEFINITIVA. Errar a digitação custa a conta:
  não há redefinição, não há suporte, não há caminho.
- **No dia em que a recuperação por e-mail existir**, ele previne um TRANSTORNO:
  errar a digitação custa um fluxo de redefinição. Continua valendo a pena — é o
  padrão da web inteira, e barato —, mas deixa de ser a única defesa contra
  perder tudo.

Por isso o que precisa mudar naquele dia não é o campo, é a FRASE: "não existe
recuperação de senha por e-mail neste app" passa a ser mentira, e é ela que
carrega o peso. Enquanto ninguém reler este arquivo, a frase sobrevive à rota
que ela descreve — a mesma classe de acoplamento por redação que já se realizou
aqui quando a mensagem do backfill sumiu da API, agora com a tela afirmando uma
ausência em vez de uma presença. **A varredura que pegaria isso é a sonda de
rota**: `forgot-password` está na lista dos 404 medidos em "Pendências de
backend", e é de lá que a mudança aparece primeiro.

### A troca de senha É o "encerrar todas as sessões" — e a ressalva viaja junto

Medido com duas sessões abertas: a troca revoga TODOS os refresh tokens, e a
segunda passou a tomar 401 no refresh na hora. Como `GET /auth/sessions` e
`POST /auth/logout-all` seguem 404, **é o único caminho que existe**, e é o que
alguém procura ao desconfiar de acesso indevido. Por isso:

- **A frase mora no card de Sessão**, que é onde se procura; **o botão continua
  sendo um só**, em Dados da conta. Duas portas para a mesma ação seriam duas
  affordances para uma coisa só, que é a recusa que o botão flutuante já
  registrou.
- ⚠️ **O CORTE NÃO É IMEDIATO, e a tela diz.** O access token já emitido é
  stateless e não consulta o banco: medido, a outra sessão continuou
  respondendo 200 em rota protegida depois da troca. Quem trocou a senha porque
  desconfia precisa saber disso.
- ⚠️ **O PRAZO NÃO VAI ESCRITO.** São 900s, lidos do `exp − iat` do próprio
  token — mas isso é `JWT_ACCESS_EXPIRES_IN`, variável de ambiente do Render. A
  tela que escrevesse "15 minutos" continuaria afirmando o valor antigo no dia
  em que ele mudasse, exatamente como o horizonte das recorrentes. Há teste
  pelo negativo, e o mutante que escreve o número derruba 1.

### ⚠️ O PAR NOVO DE TOKENS PRECISA SER ADOTADO, senão quem troca a senha é deslogado

A troca revoga todos os refresh tokens — **o desta sessão inclusive** — e
devolve um par novo no corpo. Seguir com o antigo deixaria a tela funcionando
até o access token expirar, e aí a renovação seria recusada: um logout alguns
minutos depois, sem relação aparente com o que se fez. `adoptTokens` grava o par
preservando o `user`, que a resposta não traz — a mesma forma e o mesmo cuidado
de `/auth/refresh`, agora numa função só.

**O nome também vai para o STORAGE, e não só para o estado.** É de lá que a
casca lê o nome ao abrir o app: sem isso, o disco de iniciais voltaria ao nome
antigo num F5 com Ajustes mostrando o novo. Há teste sobre a sessão gravada, e
os dois mutantes (não adotar o par, não gravar o nome) derrubam um cada.

### O 401 é do CAMPO, e quem decide é o STATUS

`parseApiError` manda para o balde geral toda mensagem que não começa com nome
de campo conhecido, e a da senha errada é uma frase em português — ela subiria
para o alto do diálogo, longe do campo que a causou. Só o **401** é
reclassificado para `currentPassword`, e a mensagem exibida é a que a API
mandou: classificar pelo TEXTO seria o acoplamento por redação que esta base já
viu se realizar quando a frase do backfill sumiu da API.

Um 401 de token expirado não chega ali: o interceptor renova e repete antes, e
só o segundo 401 propaga. O preço é uma rotação de refresh token gasta quando a
senha atual está errada — medido, e **o interceptor não foi mexido de
propósito**: distinguir "senha errada" de "sessão expirada" exigiria ler o texto
da recusa, e o remédio seria pior.

### O que a passada mediu (Chrome headless por CDP, contra a API local)

Round trip completo pela TELA, não por payload: editar o nome gravou na API
(`GET /users/me` confirma), atualizou o `<dl>`, o disco de iniciais e a sessão
gravada; trocar a senha fechou o diálogo, manteve a rota em `/ajustes`, deixou
esta sessão renovando (200) e a outra morta (401), e a senha antiga passou a dar
401 no login.

| medição (1440–1680px)              | escuro  | claro   |
| ---------------------------------- | ------- | ------- |
| contraste de "Editar nome"         | 13,61:1 | 16,17:1 |
| contraste de "Trocar senha"        | 9,78:1  | 9,22:1  |
| nota da moeda / nota das sessões   | 4,66:1  | 5,83:1  |
| prosa acima de 78 caracteres/linha | **0**   | **0**   |
| vão acima de 450px                 | **0**   | **0**   |

⚠️ **A varredura achou DOIS defeitos PRÉ-EXISTENTES nesta tela, e os dois eram
invisíveis para a suíte** — a oitava vez que "guarda verde quer dizer não achei
o que sei procurar" se confirma aqui:

1. **Os quatro `.note` corriam a 81 caracteres por linha** (604px). Dois deles
   eram meus, dois estavam lá desde agosto. O teto é `70ch`, em `ch` porque o
   problema É contagem de caractere.
2. **`dl > div` punha o rótulo a 493px do valor**, acima do teto de 450 do
   instrumento — o mesmo defeito que a lista de contas da Início já tinha pago.
   Teto de `34rem`, que é o número que a base já usa para linha de duas pontas.

No estreito (iframe de 390px, que é o método confiável desta base): coluna
única, alvos de 44px nos dois botões, zero rolagem horizontal e nada mais largo
que a viewport. Acessibilidade medida na tela: o submit inválido leva o foco ao
primeiro campo com erro, `aria-invalid` e `is-invalid` entram, o
`aria-describedby` resolve para a mensagem REAL (não para o bloco vazio da API)
e o fundo fica `inert`.

**As guardas foram ligadas sobre os diálogos ABERTOS**, que é superfície nova
que spec nenhum renderizava, e o controle foi feito: um `<div>` com fundo, raio
e acolchoamento dentro do diálogo é ACUSADO pelo `card-guard` — o verde é sobre
algo, e não sobre nada.

### O que NÃO foi feito

- **Excluir a conta.** `DELETE /users/me` existe e foi medido; não tem tela. É a
  ação mais destrutiva do app e merece rodada própria — o e-mail digitado como
  confirmação, o recibo mostrado na tela, e o que fazer com a sessão depois.
- **Editar o fuso horário**, pela razão da tabela acima.
- **Encerrar uma sessão específica.** Não há `GET /auth/sessions`: não dá nem
  para listar quais existem, então não há o que oferecer.
- **Reagir ao `deletedAt`/`emailVerifiedAt`** do perfil: os dois vêm no payload
  e nenhum tem fluxo por trás.

## Excluir a conta (11/09/2026)

`DELETE /users/me` existia desde antes desta rodada e não tinha tela — era a
metade que faltava da entrega do perfil. A rota exige a senha atual e o e-mail
da conta digitado, e responde **200 com o inventário do que apagou**, tabela por
tabela. Não há lixeira, não há desfazer e não há cópia.

### ⚠️ O QUE ACONTECE COM A SESSÃO DEPOIS — medido, e é PIOR que o documentado

O docblock da API afirma que o token órfão "só encontra 404 em toda rota". Medido
em 11/09/2026, com o access token ainda válido logo depois da exclusão:

| rota                     | resposta                     |
| ------------------------ | ---------------------------- |
| `GET /users/me`          | **200 com corpo VAZIO**      |
| `GET /accounts`          | **200 `[]`**                 |
| `GET /transactions`      | **200 `[]`**                 |
| `GET /dashboard/summary` | **200, tudo zerado**         |
| `POST /accounts`         | **500** (FK para quem sumiu) |

Ou seja: nada de 404 e nada de 401. Sem intervenção do front, quem apagou a conta
continuaria navegando num app que parece **funcionando e recém-criado** — saldo
R$ 0,00, nenhum lançamento —, indistinguível de uma conta nova. Nada estoura,
nada redireciona, e **não existe erro nenhum para o interceptor derrubar**; só a
primeira ESCRITA responde 500.

**Por isso a sessão morre no front, no instante da resposta**, e não em reação a
um erro que não vem (`AuthService.deleteAccount`). É a diferença entre encerrar
a sessão e esperar que ela caia sozinha.

### O recibo é TELA, e vive fora da casca

`/conta-excluida`, sem `authGuard` — exigir sessão ali seria exigir exatamente o
que acabou de deixar de existir. O recibo é o único registro que sobra: entregá-lo
num toast de cinco segundos poria o único documento da operação mais destrutiva do
app no formato mais passageiro da base. Ele fica, e sai quando a pessoa decidir.

O `AccountDeletionState` o guarda **em memória**, não em `localStorage`: gravar o
inventário de uma conta apagada no navegador contradiz o que a pessoa acabou de
pedir, e sobreviver a um F5 não é propriedade desejável — seria o recibo de uma
conta que não existe reaparecendo dias depois. A tela diz que ele aparece uma vez
só e oferece copiar. Sem recibo em memória, ela **não afirma que houve exclusão
nenhuma**: diz que não tem o que mostrar.

#### ⚠️ A COLUNA DO RECIBO NÃO FECHAVA, e errava por um

Medido: `totalRows` veio **23** com as treze linhas de `deleted` somando **22**. A
diferença é o registro do PRÓPRIO USUÁRIO, que a API apaga e conta no total sem
listar — `DELETION_ORDER` cobre as tabelas do usuário, não a linha dele
(`totalRows += 1` depois do `delete(User)`, no código de lá).

Num documento sem segunda via, uma coluna que não soma é a mesma classe da fatura
ao lado da dívida sem a explicação da diferença: dois números certos que parecem
erro, e ninguém mais a quem perguntar. `linhaQueFecha` acrescenta a linha que
falta — **com rótulo que se adapta**: com diferença de 1 ela nomeia o que é
(medido); acima disso diz só "outros registros da conta", porque afirmar a
composição do `+1` seria acoplar a tela a uma regra da API que ela não controla.

#### ⚠️ Chave desconhecida NUNCA é descartada

O tipo de `deleted` é `Record<string, number>` de propósito. Uma união de chaves
conhecidas seria mais bonita e faria a tela sumir em silêncio com uma tabela que a
API passasse a apagar — no único registro do que foi destruído, e sem nada
denunciar, porque o total continua vindo pronto e bateria com a soma que ninguém
confere. Chave que a tela não conhece sai com o nome cru. Há teste.

### O que a confirmação diz ANTES, e o que ela se recusa a dizer

Quem confirma precisa saber o tamanho do que está confirmando, e o recibo chega
tarde para isso. **Não existe rota de preview**, então o diálogo mostra:

- **contagem exata das quatro listas de raiz** — e elas são recarregadas com
  `includeArchived` ao abrir, senão a conta arquivada ficaria de fora e o número
  diria MENOS do que vai sair;
- **as outras oito pelo NOME, sem número**, com a frase dizendo que a contagem
  exata vem no recibo.

⚠️ **NUNCA UM TOTAL.** Somar o que se sabe e chamar de total seria o número
parcial com cara de completo que esta base recusa em todo lugar — e aqui ele
subestimaria o estrago. Contar lançamentos e operações exigiria baixar listas que
crescem sem limite, e uma contagem tirada de lista que um dia pode paginar viraria
"contagem da primeira página" em silêncio. **O conserto certo é uma rota de
preview na API**, e está declarado em "Pendências de backend".

Os nomes das duas listas — a de antes e a do recibo — saem do **mesmo mapa**
(`core/models/account-deletion.ts`). Em dois lugares eles divergiriam, e a
divergência aqui tem forma cruel: confirmar "lançamentos e aplicações" e receber
um recibo falando de "transações e renda fixa", sem saber se é a mesma coisa.

### ⚠️ A DISTÂNCIA É A PRIMEIRA DEFESA

Card próprio, por último na coluna. Não entra no card de Sessão (sair e apagar não
são vizinhos: um se desfaz entrando de novo) e muito menos ao lado de "Editar
nome". É o mesmo argumento que separa o yield on cost do valor de mercado: o que
impede a leitura errada é onde a coisa mora, não o aviso escrito nela. Há teste, e
o mutante que devolve o botão para Dados da conta derruba 1.

### ⚠️ O DEFEITO QUE A TELA REVELOU NO INTERCEPTOR — senha errada DESLOGAVA

Achado no navegador, com a suíte verde e com o defeito **desde o primeiro commit
do projeto**. No `authInterceptor`, o `catchError` que chama `forceLogout` vinha
DEPOIS do `switchMap`, então cobria duas coisas: a renovação e a requisição
refeita. O docblock afirmava o contrário — _"a requisição refeita fica fora deste
`catchError`"_ — e a afirmação sobreviveu porque nada a exercitava.

O efeito só aparece onde **um 401 significa CREDENCIAL ERRADA, e não sessão
expirada** — o que é exatamente o caso das duas rotas que pedem a senha atual com
o usuário já logado: `POST /auth/change-password` e `DELETE /users/me`. Medido: a
senha errada no diálogo de exclusão renovava a sessão (com sucesso), repetia a
requisição, tomava o segundo 401 — e **deslogava quem só tinha errado a senha**.

**Nenhum teste pegou, e o motivo é estrutural:** os specs de tela mockam o HTTP
sem interceptor nenhum, e o e2e nunca exercitou credencial errada. É a nona
ocorrência de "a suíte verde não é a tela conferida", e a primeira em que o
defeito estava numa peça que TODA tela usa.

O conserto é a ordem: `catchError` ANTES do `switchMap`, para ele ver só a
renovação. Nasceu daí o `auth.interceptor.spec.ts`, que não existia — a peça mais
central do app não tinha spec próprio —, e o mutante que devolve a ordem antiga
derruba o teste da senha errada.

⚠️ **Isto também consertou o diálogo de senha entregue no dia anterior**, que
tinha o mesmo defeito e onde ele nunca foi exercitado: só o caminho feliz fora
medido.

### O que a passada mediu (Chrome headless por CDP, contra a API local)

Fluxo inteiro pela TELA, com massa real: senha errada → erro no campo **e sessão
viva**; e-mail errado → recusado sem ida à API; exclusão de verdade →
`/conta-excluida`, `localStorage` limpo, recibo com as 13 tabelas mais a linha que
fecha, **soma 40 = total 40**.

| medição                          | escuro | claro  |
| -------------------------------- | ------ | ------ |
| linha com valor                  | 7,74:1 | 9,07:1 |
| linha zerada (apagada)           | 5,84:1 | 5,63:1 |
| ressalva da API                  | 5,84:1 | 5,63:1 |
| prosa acima de 78 cpl · vão >450 | 0 · 0  | 0 · 0  |

Face do número em Plex, rótulo em Archivo. No estreito (390px): zero rolagem
horizontal, nada mais largo que a viewport, alvos de 44px.

⚠️ **A `card-guard` pegou um reflexo meu no caminho**: eu tinha dado ao inventário
do diálogo `padding` + raio + `--glass-sunken` porque era a informação mais
importante da tela. É exatamente o que ela existe para impedir — peso não se
expressa inventando superfície. Virou fio, título e lista.

⚠️ **E um teste meu passava pelo motivo errado:** o dublê de HTTP devolvia a MESMA
lista de contas com e sem `includeArchived`, então o teste da conta arquivada
media o fixture, não a tela. Achado rodando o mutante. Hoje o dublê responde como
a API responde, e o mutante morre.

### O que NÃO foi feito

- **Preview da exclusão** — depende da API (ver "Pendências de backend").
- **Exportar os dados antes de apagar.** Seria a saída honesta para quem quer sair
  levando o histórico, e não existe rota de exportação completa: o CSV do Fiscal é
  de apuração, não de ledger. Fica declarado, não feito.
- **Desfazer com prazo** (soft delete com purga). A API decidiu contra, com razão
  escrita: a purga dependeria de um CRON que não existe e viraria "nunca apagado"
  com aparência de apagado.

## Pendências de backend

Limitações da API que a UI hoje contorna. A correção adequada é no `aloca-api`.

Duas pendências que estavam aqui foram FECHADAS na API e saíram desta lista: o 500 em
meta de alocação duplicada (o módulo inteiro foi removido, e o `UniqueViolationFilter`
que nasceu dali continua traduzindo unique em 409 para o resto) e a ausência de
agregado mensal do fluxo de caixa — `GET /transactions/summary?month=` existe e o
dashboard consome.

- **`?operationId=` é gerado e não é lido por ninguém.** A lista de
  lançamentos linka a linha vinculada para
  `/investimentos/operacoes?operationId=<id>`, e a tela de operações nunca leu
  esse parâmetro — conferido em 27/08/2026 e também no commit anterior à troca
  de ids, então não é regressão dela. O link leva à tela certa; só não destaca
  a linha, e quem clicou procura a operação na lista. O conserto é ler o
  parâmetro e destacar, como `?application=` já faz na renda fixa.

- **Não há recorte por DATA DA COMPRA — "quanto gastei em agosto" não é
  respondível.** Conferido na produção em 25/08/2026: `GET /transactions`
  filtra por `month` (que é COMPETÊNCIA), `status`, `type`, `categoryId` e
  `accountId`; `GET /transactions/summary` aceita só `month`. Nenhum dos dois
  recorta por `paidAt` nem por data da compra.

  Consequência: para quem usa cartão, a pergunta que a Início naturalmente
  provoca — quanto saiu no mês corrente — não tem resposta. A competência de
  uma compra de agosto é a fatura de setembro, e o resumo de agosto vem zerado.
  O app hoje consegue ser CLARO sobre isso (ver "Dois regimes na mesma lista"),
  mas não consegue dar o número.

  ✅ **A METADE DO RESUMO FOI DESBLOQUEADA EM 02/09/2026.**
  `GET /transactions/summary` passou a aceitar `accountId` e `categoryId`, e os
  três cards existem — ver "Os três cards de Lançamentos". A hierarquia é a que
  já estava decidida: "Sobrando" leva `ui-figure is-closing` e os outros dois
  não; três pesos iguais seria três teses e nenhuma.

  **O que continua bloqueado é o recorte por data da COMPRA, e só ele.** O
  resumo segue sendo por competência, então para quem usa cartão "quanto saiu
  este mês" continua sem resposta — os cards são honestos sobre o mês de
  competência, não sobre o mês da compra. Os dois chips que a rota não expressa
  (`type`/`status` e "qualquer cartão") são limitação menor e declarada na
  própria tela.

  ⚠️ **Não contornar com varredura de meses vizinhos.** É a saída que parece
  óbvia e falha em silêncio: uma compra em 24x gera 24 competências espalhadas
  por dois anos, todas com o MESMO `paidAt`. Qualquer janela fixa de meses
  acerta em 1x e 2x — que é o que existe numa conta de teste — e passa a
  perder parcelas no primeiro parcelamento longo, sem erro nenhum aparecer. O
  conserto é na API: um recorte por `paidAt`/janela de compra, ou um
  `purchaseMonth` no agregado.

- **A conta tem escrita quase completa; falta só recuperar senha.** Conferido
  rota a rota em 18/08/2026 (quando tudo respondia 404), de novo em 20/08/2026
  e mais uma vez em **10/09/2026**, desta vez contra a API rodando sobre
  Postgres em container — nenhum usuário órfão nesta medição. **Nada disso está
  no Swagger**, que é o motivo de a sonda ser rota a rota e não leitura de doc.

  **Existem hoje** (medidos em 10/09/2026, com o corpo de cada recusa):

  - `PATCH /users/me` → 200. Aceita **`name` e `timezone`**, e só. `name` é
    2–120 com `trim`; `timezone` é validado contra a lista IANA do runtime
    (`"Marte/Olympus"` → 400). Corpo vazio → 400 `"Informe ao menos um campo
para atualizar (name ou timezone)"`. Devolve o usuário inteiro.
  - `POST /auth/change-password` → 200. `currentPassword` + `newPassword` (8 a
    72). Senha atual errada → 401 `"Senha atual incorreta"`; nova igual à atual
    → 400. **Revoga TODOS os refresh tokens** e devolve um par novo.
  - `DELETE /users/me` → **200 com recibo**, e não 204. Exige `currentPassword`
    (identidade) e `confirmation` com o e-mail da conta digitado (intenção,
    verificável no servidor — um booleano não seria). Confirmação errada → 400.
    O corpo traz o inventário tabela por tabela, `totalRows` e o par
    `answers`/`doesNotAnswer`. Medido: apagou uma conta de teste com 19 linhas,
    17 delas as categorias padrão, e o login seguinte respondeu 401.

  ⚠️ **`baseCurrency` continua não editável** — 400 `"property baseCurrency
should not exist"` —, e agora com a razão escrita no DTO da API, que vale
  mais que a ausência: ela não é campo de formatação, é a moeda em que o ledger
  inteiro já está denominado, e não existe tabela de câmbio nem cotação
  histórica em lugar nenhum do projeto. Trocá-la não converteria nada, só faria
  os mesmos números significarem outra coisa retroativamente, inclusive na
  apuração de IR, que é regra brasileira em reais. Por isso o front segue
  formatando em `pt-BR` com `BRL` fixo. **O alerta continua válido para o dia
  em que a API aceitar `baseCurrency`:** a formatação precisa passar a
  respeitá-la na mesma entrega — senão a tela exibe dólar com cifrão de real, e
  o erro não aparece em teste nenhum, porque tudo continua "funcionando".

  ⚠️ **`email` também é recusado** (400 `"property email should not exist"`), e
  **não existe fluxo de verificação nenhum**: `emailVerifiedAt` está no schema
  e na entidade e rota nenhuma o escreve — é coluna morta, não fluxo desligado.
  Não há, portanto, o risco de trocar e-mail sem confirmar: não dá para trocar.

  **Continuam 404** (medidos em 10/09/2026): `PUT /users/me`,
  `PATCH /auth/password`, `POST /auth/forgot-password`, `GET /auth/sessions` e
  `POST /auth/logout-all`.

  O que ainda é pendência de backend, agora uma só:

  1. **Recuperar senha por e-mail** — `POST /auth/forgot-password` segue 404, e
     depende de infraestrutura de e-mail que o `aloca-api` declaradamente não
     tem (6f, fora de escopo). ⚠️ **Isso deixou de ser só uma ausência e virou
     RISCO DE PERDA DE CONTA no dia em que a troca de senha ganhou tela**: uma
     senha nova digitada errada não tem caminho de volta por rota nenhuma. É o
     que paga o terceiro campo do diálogo (a confirmação), que a API não pede —
     ver "Perfil e senha em Ajustes".

  ✅ **FECHADA — excluir a conta**, dos dois lados. `DELETE /users/me` existe,
  foi medido de ponta a ponta, e ganhou tela em 11/09/2026 (ver "Excluir a
  conta"). Com ele cai também a consequência prática que esta lista registrava
  desde agosto: conta de teste criada contra a produção tem como ser apagada,
  agora pelo próprio app, e passada nova não precisa deixar órfão.

  ⚠️ **O QUE SOBROU É UMA PENDÊNCIA NOVA, e ela é da API: o token órfão não é
  recusado.** O docblock de lá afirma que ele "só encontra 404 em toda rota";
  medido em 11/09/2026, toda LEITURA responde **200 com dados vazios** —
  `GET /users/me` devolve corpo vazio, `/accounts` e `/transactions` devolvem
  `[]`, `/dashboard/summary` devolve tudo zerado — e só a ESCRITA responde 500,
  por violação de FK. O front encerra a sessão por conta própria e por isso a
  tela não fica nesse estado, mas **qualquer outro cliente da API fica**, e o
  modo de falha é o pior: parece uma conta nova funcionando. O conserto certo é
  do lado da API — a validação do JWT conferir a existência do usuário, ou um
  401 quando ele não existe.

  ⚠️ **Falta um PREVIEW da exclusão.** Hoje a contagem completa só existe
  DEPOIS de apagar, dentro do recibo, e o diálogo de confirmação consegue
  afirmar número só das quatro listas de raiz — as outras oito ele nomeia sem
  contar (ver "O que a confirmação diz ANTES"). Um `GET /users/me/deletion-preview`
  com o mesmo `DeletionTally` do recibo fecharia isso, e é a diferença entre
  confirmar sabendo o tamanho e confirmar no escuro.

  ✅ **FECHADA — encerrar as outras sessões**, por um caminho que não era o
  esperado. `GET /auth/sessions` e `POST /auth/logout-all` seguem 404, mas a
  troca de senha revoga todos os refresh tokens: medido com duas sessões
  abertas, a segunda passou a tomar 401 no refresh na hora. **É o único
  caminho que existe hoje, e a tela de Ajustes diz isso** — é o que alguém
  procura ao desconfiar de acesso indevido. A ressalva viaja junto: o access
  token já emitido é stateless e não consulta o banco, então o outro aparelho
  pode continuar respondendo até ele expirar.

  ✅ **FECHADA — a tela.** `PATCH /users/me` e `POST /auth/change-password`
  passaram a ser consumidos em 10/09/2026. Ver "Perfil e senha em Ajustes".
