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
| Lançamentos   | `/lancamentos`   | Abas: Lançamentos e Orçamento; transferência entre contas; recorte por conta                                             |
| Investimentos | `/investimentos` | **Patrimônio total (tese, acima das abas)**; abas Variável e Renda fixa; blocos de evolução e projeção; importação da B3 |
| Fiscal        | `/fiscal`        | Uma tela: alternador Mês/Ano, resultado, exportar                                                                        |
| Ajustes       | `/ajustes`       | Perfil, **Contas**, Categorias, Corretoras, Ativos                                                                       |

Sub-rotas: `/lancamentos/orcamento`, `/investimentos/renda-fixa`,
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

### ⚠️ Os três estados, e o do meio é o que se erra

`gainStateOf` (em `shared/format/gain-state.ts`) classifica em `value`, `absent` e
`refused`. **`absent` e `refused` têm os dois `value: null`** — o que os separa é
`previousMonth`.

- **`absent`** é "não há mês anterior": estado NORMAL de toda série que começa, sem conserto
  possível. **Não aparece na tela.** Uma linha dizendo isso seria ruído permanente para quem
  acabou de montar a carteira.
- **`refused`** é troca de base ou mês faltando: tem causa, tem frase e quase sempre tem
  saída. **Aparece, com o `refusedBecause` da API renderizado como veio** — um traço mudo
  faria a pessoa procurar um defeito que não existe.

A regra foi EXTRAÍDA do `patrimony-series.component` quando a Início passou a receber o
mesmo bloco: duas classificações do mesmo dado divergiriam na primeira mudança, e a que fica
errada é sempre a que ninguém está olhando.

### A ressalva do provento sai COM o ganho, não no lugar dele

Provento não é modelado como saída de caixa: na data-ex o preço cai, a posição não muda e o
ganho sai menor exatamente pelo valor do dividendo. No Brasil isso é quase toda carteira, e
o silêncio faria a carteira de dividendos parecer a que menos rende. Por isso o
`doesNotAnswer` acompanha o número calculado, e não só as recusas.

### SEM porcentagem, e isso é decisão, não esquecimento

O protótipo mostra "+1,9%" ao lado. A razão entre início e fim é RENTABILIDADE: cálculo
financeiro, com os mesmos vazamentos do ganho escondidos atrás de um número que parece
exato — e uma porcentagem esconde o viés pior que um valor absoluto, porque R$ 500,00 se
compara com os dividendos recebidos e "1,9%" não. Há teste pelo negativo que falha se uma
porcentagem aparecer ali.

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
**não entra**, e a razão é a mesma que recusou o "+1,9%" ao lado do patrimônio total: é
RENTABILIDADE, e rentabilidade é cálculo financeiro.

Registrado aqui com nome próprio para **não voltar como omissão** — alguém portando a
tabela do protótipo vai encontrar a coluna vazia e supor esquecimento. Os três motivos, os
mesmos do ganho mensal:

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

**DÍVIDA DECLARADA — dois avisos não tratados.** O `retroactiveWarning` nunca
foi reproduzido, e tratar no escuro um campo cujo formato não se conhece é
escrever tela contra suposição. O aviso de mudança de `dueDay` também não foi
exercitado: o `closingRuleChangeWarning` documentado acima é o do dia de
FECHAMENTO, medido; o do vencimento não. Se algum dos dois vier, hoje ele é
descartado em silêncio.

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

### LARGURA DE LINHA NÃO VIRA GUARDA, e a razão é medida

A pergunta se impôs quando os tetos de `34rem` e `70ch` foram aplicados à mão
pela terceira vez. Resposta: **não dá**, e os dois motivos são medição, não
estimativa.

**1. O jsdom não faz layout.** Medido com um `.row` de 1270px declarado:
`getBoundingClientRect()` devolve **0** para o container e para os filhos, e o
vão calculado dá **0**. O que ele devolve é a DECLARAÇÃO ecoada —
`getComputedStyle().width` volta `832px` porque foi isso que o `.scss` escreveu,
e `justifyContent` volta `space-between`. Ou seja: dá para ler o que foi
declarado, nunca o que foi renderizado. As três guardas de DOM não podem medir
isto, e não é falha delas.

**2. Um predicado sobre o `.scss` não consegue decidir.** A varredura acha **20
regras com `space-between`, 19 sem `max-width` no mesmo bloco** — e a maioria
está CERTA, porque o limite vem de um ancestral. Conferido caso a caso:

| regra                        | teto no pai, no mesmo arquivo?    |
| ---------------------------- | --------------------------------- |
| `.accounts li` (Início)      | sim — `.accounts` tem `34rem`     |
| `.prejuizos li` (Fiscal)     | sim                               |
| **`.cadastro li`** (Ajustes) | **não, e mesmo assim está certa** |
| **`dl > div`** (Ajustes)     | **não, e mesmo assim está certa** |
| **`.toolbar`** (Posições)    | **não**                           |

As três últimas rendem bem porque o cartão mede ~604px na tela, limitado pelo
`.stack` — que mora em OUTRO arquivo. **Boundedness é propriedade de layout
herdada de ancestral que o componente não escreve**, então o predicado
acusaria três regras corretas de cada cinco. Guarda que grita lobo é guarda que
alguém silencia, e silenciada é pior que inexistente.

**O que existe no lugar:**

- **`tools/varredura-de-largura.js`** — o instrumento, para colar no console
  com a tela aberta em janela larga e com dado. Ele acha as duas coisas (prosa
  acima de ~78 caracteres por linha, vão acima de 400px em `space-between`) e
  foi o que achou os defeitos de 01/09. Existe para a passada não ser
  re-improvisada a cada rodada.
- **Item declarado do checklist da passada**, abaixo.

⚠️ **O caminho para virar CI existe e tem preço nomeado:** rodar os componentes
num navegador de verdade (Vitest em modo browser, ou Playwright), com viewport
largo forçado e conteúdo realista. Aí há layout e a medição é a mesma que o
instrumento faz. O custo é infraestrutura que este projeto não tem — outro
runner, navegador no CI, e fixtures com texto de tamanho realista. **Decisão em
aberto, não recusada.**

### A PASSADA DE 02/09/2026 — Lançamentos e Fiscal, e o estreito enfim

**O estreito era alcançável o tempo todo.** O `resize_window` FUNCIONA; o que
falhou em 01/09 foi eu medir na aba errada depois de navegar. Confirmado a
500px de `innerWidth`. Não é preciso emulação nem DevTools.

**O que o estreito mostrou, medido:**

|                          | medido                                                      |                              |
| ------------------------ | ----------------------------------------------------------- | ---------------------------- |
| barra inferior           | **56px** de alvo, `position: static`                        | ✓                            |
| sobreposição             | `elementFromPoint` no topo da barra devolve a PRÓPRIA barra | ✓ a garantia estrutural vale |
| **chips de Lançamentos** | **32px**                                                    | ✗ meu                        |
| **subnav**               | **41px**                                                    | ✗ pré-existente              |

⚠️ **A REGRA DE ALVO TEM DUAS METADES E EU ESCREVI SÓ UMA.** O app corta por
CAPACIDADE (`pointer: coarse`) **e por LARGURA** (`below($bp-md)`), e a segunda
existe justamente porque é a que dá para conferir redimensionando a janela. Nos
chips escrevi só a primeira, e num desktop estreito eles ficaram em 32px. A
subnav não tinha nenhuma das duas: a regra global de 44px mora em `styles.scss`
mas é **escopada a BOTÃO** e nunca alcançou aqueles links. Corrigidas as duas,
nos três layouts que têm subnav.

**A varredura de largura, em janela de 1680px:**

- **Lançamentos: a declaração permanente do regime corria a 176 caracteres por
  linha** — 2,3× o teto. É a frase que NÃO sai; o que faltava era teto. Com
  `70ch`, 70 medidos.
- **Fiscal: zero prosa acima do teto.** Os consertos de 01/09 aguentaram.
- Os vãos de 402 a 431px em Fiscal são o resultado natural de uma linha já
  limitada em `34rem` (544px) — não são defeito, e o teto do instrumento subiu
  de 400 para **450** para não acusar o próprio conserto que ele pede.
- ⚠️ **Falso positivo conhecido, agora documentado no instrumento:** o
  CABEÇALHO de página mede ~508px de vão, e ali `space-between` é o layout, não
  rótulo longe do valor.

⚠️ **A SIGLA SAÍA COMO `ºE`, e só o dado real pegou.** A categoria "13º e
férias" é semeada pela PRÓPRIA API; o predicado limpava com `\p{L}` e cortava
dois caracteres, e `º` (indicador ordinal masculino) **é letra em Unicode**.
Nenhuma fixture tinha ordinal, então nenhum teste via. Hoje as iniciais saem de
PALAVRAS, descartando as de uma letra — "Impostos e taxas" dava `IE` e dá `IT`.
Há teste por caso, e o mutante que devolve o predicado antigo derruba três.

**A conta desta passada também ficou.** `DELETE /users/me` segue 404. Apagados:
4 operações, 12 transações, 2 ativos, 1 corretora e 3 contas (duas delas
cartão). **Fica:** o usuário `id 9` (`passada-1788308410@aloca.test`) e as 17
categorias padrão, que a API recusa excluir com 409. Sessão revogada. Somando
com a de 01/09, são **dois usuários órfãos** — e é o preço declarado de validar
contra produção sem endpoint de exclusão.

### A PASSADA DE 02/09/2026 (2) — Início em duas colunas, e o estreito por IFRAME

**O `resize_window` é INSTÁVEL: pegou numa rodada e não pegou na seguinte.** O
caminho confiável é **iframe com viewport próprio** — media query dentro de
iframe responde à largura DELE, não à da janela. Um `<iframe src="/rota">` de
390px dá `innerWidth` 386 e as media queries disparam certo. É assim que o
estreito deve ser conferido daqui em diante.

**O empilhamento de Faturas, enfim visto:** o grid colapsa para uma coluna
(322px), as duas colunas empilham na ordem fatura → dívida, as pílulas de mês
medem 44px e não há rolagem horizontal. Estava certo desde que foi portado.

**Medido no estreito (386px), nas três telas:** barra inferior 56px, subnav
44px, chips 44px, rolagem horizontal zero. Os consertos de alvo da rodada
anterior valem.

⚠️ **`.month-nav` ESTOURAVA 20px e não aparecia como rolagem.** O `<h1>` e o
seletor de mês somavam **406px num viewport de 386**, sem `flex-wrap`, e o
seletor ficava cortado pela borda — o controle que troca o mês, ilegível. Um
ancestral continha o estouro, então `scrollWidth` dava zero: **só a medição de
largura POR ELEMENTO pega**. Anterior a esta rodada.

### A INÍCIO EM DUAS COLUNAS, e a fatura mudou de lugar por medição

A fatura saiu de dentro do bloco de saldo e virou **card próprio**
(`invoice-block`), levando junto a busca das faturas e os quatro derivados.
Nada de prosa saiu: a comparação dívida × fatura com os três casos do
`@switch`, a frase do que a dívida não contou e a convenção vieram inteiras.

⚠️ **ELA FICA NA COLUNA DO SALDO, e a razão é medida.** Com ela à direita, a
coluna esquerda ficava com **271px de altura contra 753px** da direita — um
card solto ao lado de uma pilha, não duas colunas. É consequência direta de
"Para onde foi agosto" ter ficado de fora (`TransactionsSummary` não tem
`byCategory`): no protótipo era ele que enchia esta coluna. Com a fatura
movida: **567 × 457**.

A ordem de leitura passou a ser **saldo → fatura → mês → atenção**, e ela é
mais coerente que a anterior: os dois números de dinheiro parado vêm juntos, e
é a essa vizinhança que o `@switch` se refere ao dizer "por isso é maior que a
fatura". Há teste de ordem de DOM — que é a ordem do teclado e do leitor de
tela, e a ordem visual quando as colunas empilham.

⚠️ **O teste que garantia essa ordem migrou de escopo.** Ele vivia em
`balance-block.component.spec` comparando `.basis` com `.cards` dentro do mesmo
componente; com a fatura em componente próprio, a ordem virou responsabilidade
da TELA. Migrou junto com os cinco testes da seção de cartão, que foram para
`invoice-block.component.spec` — nenhum foi apagado.

⚠️ **E um teste meu nasceu vazio.** A primeira versão do teste pelo negativo
sobre reordenação lia `getComputedStyle(col).order` e esperava `'0'`: o jsdom
devolve **string vazia** para propriedade não declarada, então ele passava sem
olhar para nada. Mesma armadilha do `:host`, segunda ocorrência minha. Hoje é
leitura de FONTE — o `.scss` não pode declarar `order` nem `grid-area`.

**A varredura de largura, rodada JUNTO com a rodada:** a prosa da fatura corria
a **83 caracteres por linha**, porque a regra de teto pegava `.invoice .muted`
e o `<p class="invoice">` INTEIRO — que é quem define a caixa — ficava sem.
Corrigido, zero prosa acima do teto.

⚠️ **Terceiro falso positivo do instrumento, agora documentado:** o cabeçalho
de `<app-card>` (título + `card-actions`) mede ~541px de vão. Como o cabeçalho
de página, ali `space-between` é o layout.

**A conta desta passada ficou, e a limpeza quase falhou em silêncio:** o access
token EXPIROU no meio dela e os `DELETE` voltaram **401** — a primeira passagem
reportou "0 contas" porque a leitura também estava sem sessão. Refeita com
login novo, apagou 10 transações e 3 contas. **Fica:** o usuário `id 10`
(`inicio-1788309754@aloca.test`) e as 17 categorias padrão. Com os anteriores,
são **três usuários órfãos**.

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

⚠️ **O item 4 usa IFRAME, não `resize_window`** — este último pegou numa
rodada e não na seguinte. Feito em 02/09 para Início, Lançamentos, Fiscal e
Faturas (o empilhamento, enfim). **Falta Ajustes.** O item 5 (os dois temas) só
foi feito em Ajustes.

⚠️ E o item 1 ganhou um irmão: **medir largura POR ELEMENTO**, não só
`scrollWidth`. O estouro do `.month-nav` não produzia rolagem porque um
ancestral o continha.

### A PASSADA COM DADO REAL DE 01/09/2026 — o que oito rodadas de guarda verde não pegaram

Primeira validação em navegador com massa de verdade desde o começo da
aproximação visual. As guardas estavam todas verdes; a tela tinha dois
defeitos que o `CLAUDE.md` **já registrava em outro lugar**, reintroduzidos por
mim em Fiscal.

Medido num monitor de 1680px, na tela do mês:

| defeito                                 | medido                               | teto que a base já usava             |
| --------------------------------------- | ------------------------------------ | ------------------------------------ |
| rótulo longe do valor (`space-between`) | **1.105px** e **1.157px**            | `34rem` da lista de contas da Início |
| prosa por linha                         | **112**, e 88 a 119 no resto da tela | `70ch` dos cartões da Início         |

⚠️ **E não era só o card novo: era a TELA.** A varredura achou seis prosas
acima de 78 caracteres por linha e sete vãos acima de 400px, e a maioria era
**pré-existente** no `assessment-block`. Depois dos tetos: uma prosa e vãos de
no máximo 431px — a mesma ordem dos 407px que a lista da Início mede.

⚠️ **NENHUMA DAS TRÊS GUARDAS PEGA ISSO, e não é falha delas.** `card-guard`
cobra superfície, `figure-guard` cobra o posto do número, `icon-guard` cobra o
ícone; **nenhuma mede LARGURA de linha nem vão entre rótulo e valor**. Guarda
verde continua querendo dizer "não achei o que sei procurar", e comprimento de
linha não está na lista. Enquanto não estiver, a passada com dado real em
janela larga é o único jeito de achar — e o custo de pular oito rodadas dela
foi este.

**O que a passada CONFIRMOU** (e portanto não precisa ser reconferido): postos
de Faturas a 36px/22px, razão 1,64, os dois em Plex; ordem de leitura fatura →
dívida; ladrilho 36×36 com raio 12px e ícone 20px, em `--surface-sunken` e
`--text-muted`, sem marca e sem semântica; todo ícone com `aria-hidden`; o
card de prejuízo com uma linha por eixo e sem total; `<h1>Ajustes</h1>` com a
aba "Geral"; as contagens derivadas de signal.

⚠️ **QUASE "CONSERTEI" UMA DECISÃO.** A faixa de meses de Faturas aparece como
Set/26, Fev/27, Jan/27, Dez, Nov, Out — fora de ordem à primeira vista, e é
`orderedMonths` pondo a fatura CORRENTE em primeiro, de propósito e com
docblock. Com as pílulas quebrando em duas linhas o salto ficou mais visível;
o rótulo longo ("Setembro de 2026" contra "Set 26" do protótipo) é o que força
a quebra. Declarado, não mexido.

⚠️ **O ESTREITO NÃO FOI VISTO.** O redimensionamento da janela não pegou
(seguiu em 1680px), então o empilhamento das duas colunas de Faturas e a barra
inferior continuam sem conferência com dado real.

⚠️ **A CONTA DE VALIDAÇÃO FICOU NO BANCO.** `DELETE /users/me` responde 404 —
é a pendência de backend já registrada. Apagados: 6 operações, 12 transações
(as pagas exigiram `PATCH /:id/unpay` antes), 3 ativos, 2 corretoras e 2 contas.
**Fica:** o usuário `id 8` (`validacao-visual-1788306885@aloca.test`) e as **17
categorias padrão**, que a API recusa excluir com 409 por serem semeadas no
cadastro da conta. A sessão foi revogada.

### INVESTIMENTOS — o `answers` real decidiu a compressão

Medido na produção em 02/09/2026, com três posições (ACAO, BDR, CRIPTO) e uma
aplicação indexada:

> "Quanto meu patrimônio vale hoje, com 1 posição entrando a CUSTO por falta
> de cotação, e renda fixa a modelo"

**Ele cobre DOIS dos três itens** que o `<ul class="parts">` repetia logo
abaixo dele — a posição a custo e a renda fixa a modelo. **Não cobre** quantas
entraram a preço nem, sobretudo, a IDADE da cotação mais velha
(`oldestPriceAsOf`), que é o que qualifica o total. A lista virou **uma linha
só**, com exatamente o que a API não diz. O fixture do spec passou a usar o
`answers` REAL: com um texto inventado, o teste pelo negativo passaria a vazio.

**Os quatro movimentos, medidos depois:** o card tem **389px com QUATRO
classes** — contra os 403px que tinha com UMA e os 585px com duas. Duas colunas
de 625px a 1680px, prosa e vãos zerados.

**A legenda de valuation virou UMA linha que enumera as bases.** ⚠️ E os
rótulos dela não podem ter vírgula interna: com os longos, a linha saía
_"a mercado, a custo, sem cotação e a modelo, com os juros contratados"_ e o
leitor conta CINCO bases onde há três. Numa lista, o separador não pode
aparecer dentro do item. Hoje: _"a mercado, a custo e a modelo."_ Os quatro
valores continuam distintos — MISTA inclusive.

⚠️ **AS CORES DAS CLASSES ERAM HEX LITERAIS, E DE DUAS RODADAS ATRÁS.**
`CLASS_COLORS` no `patrimony-total.component.ts` trazia
`#1d4ed8 · #7c3aed · #b45309 · #047857` — a paleta ANTERIOR à rodada de
identidade, que o próprio `_tokens.scss` registra ter trocado (`#047857` virou
`#0f6c4a` ali). Congelados num literal de TS, ficavam fora de qualquer
varredura de `.scss` **e não trocavam com o tema**: a barra pintava cores
claras no escuro. Achado ao aquecer a paleta — o aquecimento não chegaria lá.
Hoje saem de `var(--class-*)`, e o mutante que devolve um hex derruba teste.

**As quatro classes aquecidas, conferidas no navegador:** as faixas resolvem
`#7fa6f0 · #c79bea · #f0a35a · #69c9a0`, piso ΔE 25,86.

**A varredura achou três prosas e um vão, todos FORA do card do patrimônio** —
nas superfícies que o protótipo não desenha: a nota de posições (99 cpl), o
aviso de posição sem cotação (176 cpl), o vazio da série (153 cpl) e a barra de
controles de posições com **1006px** entre os extremos. Sem referência visual,
o teto vem do conteúdo. Todos zerados depois.

**Estreito (386px):** as duas colunas colapsam para 304px, zero rolagem
horizontal, nada estoura, abas 49px e barra 56px.

**A massa foi apagada por inteiro** — 1 aplicação, 3 operações, 3 ativos, 1
corretora. **Fica** o usuário `id 11` (`invest-1788341544@aloca.test`) e as 17
categorias padrão. Com os anteriores, **quatro usuários órfãos**.

⚠️ **NÃO EXISTE CLASSE `FII`.** As quatro são `ACAO`, `BDR`, `CRIPTO`,
`RENDA_FIXA` — o protótipo desenha "Ações, Renda fixa, FIIs, Cripto" e a
terceira não existe no modelo. Quem for portar a legenda dele vai tentar criar.

## A RODADA DO VIDRO (03/09/2026) — o pacote que estava recusado, medido junto

O redesign de `design/export/` foi aplicado por inteiro: material translúcido, lavagem
de três halos, cápsula em todo estado escolhido, barra inferior com glifo. **Nenhuma
rota, chamada de API, payload ou regra de produto mudou.**

### ⚠️ A RECUSA ANTERIOR CAIU PELA RAZÃO QUE ELA MESMA REGISTRAVA

A seção "O VIDRO FICOU FORA" fechava dizendo que lavagem intensa e vidro são **uma peça
só**, que avaliá-los em separado foi o erro estrutural daquela sequência, e que retomar o
pacote começa por **medir os dois JUNTOS**. Foi o que esta rodada fez. Os três argumentos
que sustentavam o opaco foram reexaminados um a um:

| argumento de então                                  | o que a medição de agora diz                          |
| --------------------------------------------------- | ----------------------------------------------------- |
| a separação CRUZA O ZERO com lavagem forte          | **verdadeiro para tinte DENTRO da faixa da página**   |
| `backdrop-filter` custa a área do cartão de 3.944px | **falso** — custa a área VISÍVEL, não a do elemento   |
| `--border-strong` a 1,76:1 é custo do vidro         | continua sendo herança, não custo (já estava escrito) |

⚠️ **O QUE RESOLVE O CRUZAMENTO É O TINTE FICAR FORA DA FAIXA DE LUMINÂNCIA DA PÁGINA.**
Com um tinte dentro dela existe um ponto em que a mistura iguala o fundo e o cartão
desaparece — medido, um tinte equivalente a `#18233b` iguala a página no MEIO da lavagem.
O tinte escolhido (`rgb(46 66 112)` a 68%) é mais claro que o ponto mais claro da página,
então a mistura só pode clarear:

| ponto da lavagem | separação cartão→página |
| ---------------- | ----------------------- |
| pico             | **1,22:1**              |
| base             | **1,49:1**              |
| (opaco de antes) | 1,144:1                 |

A separação MELHOROU nas duas pontas, e agora tem a mesma polaridade em toda a página.
No claro, tinte branco a 72%: **1,18:1**.

### O que fixou os alfas: o texto que fica DIRETO na página

Com a separação constante por construção, o limite da lavagem deixou de ser o cartão e
passou a ser `--text-muted` fora dele. Os halos de 55% e 50% do redesign derrubam o muted
para **3,05:1** sobre a página. Em 10% e 12% ele fica em 6,24:1.

⚠️ **DOIS TOKENS SUBIRAM DE TOM, e só por medição:** `--text-muted` (era `#98a1ae`, 4,16:1
sobre o vidro no ponto mais claro) e `--class-acao` (era `#7fa6f0`, 4,47:1). Os dois
reprovavam AA sobre o material. A distância perceptual entre as quatro classes não se
moveu.

Medido no navegador em 03/09/2026, sobre o cartão no ponto MAIS CLARO (o pior caso):

- **escuro** — text-strong 9,87 · text 6,80 · muted 5,13 · accent 8,60 · primary 5,04 ·
  positive 6,23 · negative 5,33 · warning 6,68 · acao 4,98 · **bdr 4,82 (o pior de todos)**
  · cripto 5,23 · renda-fixa 5,42
- **claro** — strong 17,06 · text 8,83 · muted 5,48 · primary 8,98 · positive 6,05 ·
  negative 6,15 · warning 6,01; muted DIRETO na página 4,66

### ⚠️ O QUE CONTINUA OPACO, e a lista é a regra

Vidro só onde há véu atrás ou onde nada legível passa. **Continuam opacos:**

- **o campo de formulário** — é onde se ESCREVE; translúcido, o contraste do que a pessoa
  acabou de digitar passaria a depender de onde o cartão está na página;
- **o rodapé grudento do diálogo** — ele passa POR CIMA do formulário que rola;
- **o painel do seletor de mês e o balão de termo** — abrem sobre a tela SEM véu, e os
  doze meses ficariam por cima da lista de lançamentos.

O diálogo, esse sim, é vidro: atrás dele há `--scrim`.

### A RECEITA MORA EM UM LUGAR SÓ, e há guarda

`shared/styles/_material.scss` (`vidro`, `barra`, `fio-de-cabelo`) e
`shared/styles/_subnav.scss`. São cinco declarações que precisam andar juntas — tinte,
desfoque, contorno, brilho da aresta e sombra — para quatro superfícies; e a subnav
existia **em três cópias**, com o mesmo comentário de alvo de toque colado nas três.

`material.spec.ts` recusa `backdrop-filter` fora do material e `.subnav` estilizada fora
do mixin. ⚠️ **A PRIMEIRA VERSÃO DA VARREDURA NASCEU CEGA:** ela ancorava a declaração no
início da linha, e o mutante `.mutante { backdrop-filter: blur(2px); }` — regra inteira
numa linha só, que é como se escreve uma regra curta — passou inteiro. Achado ao RODAR o
mutante. É a sétima vez que a mesma forma aparece aqui, e a primeira em que o autoteste a
pegou antes de a guarda entrar verde no repositório.

### ⚠️ TRÊS DEFEITOS PRÉ-EXISTENTES QUE O VIDRO REVELOU

1. **NENHUMA aba da subnav de Lançamentos ficava marcada.** `{ exact: true }` é açúcar
   para comparar caminho **e query string**; o link carrega `?month=` de propósito, e ao
   cair em `/lancamentos` sem query — o caminho normal, vindo da barra do cabeçalho —
   nada casava. As outras duas falhavam pela porta vizinha: o padrão de `queryParams` é
   `'subset'`, e `?month` não é subconjunto de query nenhuma. Hoje as três usam
   `queryParams: 'ignored'`, com `paths` exato na primeira e subconjunto nas outras. **Com
   o sublinhado a ausência passava por discrição; com a cápsula ela ficou óbvia.**
2. **Selo vazio desenhava uma pílula.** Com o contorno que o material trouxe, um
   `.ui-badge` sem texto passou a desenhar 26px do lado do ticker — uma marca visível
   afirmando algo que ninguém escreveu. Hoje `:empty` não desenha.
3. **O hover do ladrilho da porta única não fazia nada.** `li app-card:hover { background }`
   pinta o HOST, que está ATRÁS do `.ui-card`. Hoje o realce viaja por variável, que
   atravessa o encapsulamento — o mesmo mecanismo do `--signed-color`.

### As mudanças de forma, e a única que é de sistema

- **CÁPSULA EM TODO ESTADO ESCOLHIDO.** Depois desta rodada, destino ativo, chip ligado,
  alternador Mês/Ano, mês selecionado, aba da subnav e botão são a mesma geometria. A aba
  sublinhada era o último sobrevivente de outro vocabulário, e dois jeitos de dizer "é
  esta que está aberta" obrigam quem lê a aprender os dois.
- **A barra inferior ganhou glifo**, com o rótulo **mantido** embaixo. ⚠️ O ícone é
  decoração: há teste exigindo glifo E rótulo escrito em cada item, porque a economia que
  alguém tenta fazer num alvo de 56px é justamente trocar um pelo outro.
- **A marca voltou a ser serifada** (`--font-word`, Georgia), como `docs/aloca-marca.html`
  e o redesign. Isso REVOGA a nota que dizia que "a marca fala na mesma voz do número": a
  voz do número é do número, e o lockup tinha decisão própria e mais antiga.
- Os três cards de Lançamentos e os blocos de apuração do Fiscal **viraram `<app-card>`**
  em vez de desenhar a própria caixa. O bloco do Fiscal desenhava borda, raio e
  `--surface-card` à mão e passava batido porque, do ponto de vista da tela que o hospeda,
  o elemento mora em OUTRO componente.
- `--radius-md` foi de 8 para 10 e `--radius-lg` de 12 para 14: com o cartão em 22px, um
  campo de 8px dentro dele lê como peça de outro sistema.

### A varredura do protótipo (04/09/2026) — o que faltava, e o que não entra

Depois da rodada, as doze telas de `design/export/` foram comparadas com o código,
uma a uma. **Duas lacunas de verdade** apareceram, e as duas foram fechadas:

- **A Início do desktop não tinha a ação mais frequente.** O protótipo põe "Novo
  lançamento" no card de saldo; o app só tinha o botão FLUTUANTE, que é mobile.
  Quem abria o app num monitor para registrar um gasto precisava ir a Lançamentos
  primeiro. ⚠️ **O botão é só desktop, espelhando a regra do flutuante** — os dois
  entregam a mesma ação pelo mesmo `?novo=1`, e juntos seriam duas affordances
  para uma coisa só. Medido: a 1680px o botão é `block` e o flutuante `none`; a
  390px o inverso. É o mesmo arranjo das duas barras de navegação.

  ⚠️ **Ele vem DEPOIS da lista de contas, e o protótipo o põe colado no número.**
  A divergência é a regra da casa: o parágrafo diz de que o total é feito e a
  lista diz QUAIS contas o formam — os três são uma cadeia, e um botão no meio
  dela parte a explicação do número. **E ele não aparece no estado vazio**, porque
  sem conta cadastrada a API recusa qualquer lançamento; ali o card já oferece a
  ação que destrava as outras.

- **"Importar da B3" não estava em Ajustes › Cadastros.** A feature existe inteira
  em `/investimentos/importar`; faltava o atalho. ⚠️ Ela é a única linha do card
  que é AÇÃO e não cadastro, e o que a justifica ali é o que ela faz com os
  cadastros: a importação cria corretora e ativo em lote. **Sem `detalhe`** — o
  protótipo escreve "Último arquivo: 12 jul 2026" e a API não devolve data de
  importação nenhuma. Há teste pelo negativo que recusa data na linha.

#### ⚠️ DUAS DO PROTÓTIPO QUE NÃO ENTRAM, com nome próprio

Registradas aqui para não voltarem como omissão, do mesmo jeito que a variação por
posição e o "3 sem uso":

1. **"pagamento não agendado", no card de Faturas.** É TEXTO DE MAQUETE.
   Agendamento de pagamento de fatura não existe em tela nenhuma **nem na API** —
   conferido. A frase promete um recurso que o app não tem, e escrevê-la faria a
   tela afirmar um estado ("não agendado") de uma coisa que não é agendável.
2. **O círculo de "a fazer" no card de atenção** (`.tick`, quatro no export). É
   ENFEITE. Não existe estado de "dispensado" na API, e inventá-lo criaria uma
   resolução FALSA competindo com a real — pagar o lançamento, rever o orçamento.
   Marcar como resolvido sem resolver é exatamente o que este bloco existe para
   evitar: o valor dele é todo item ser acionável.

### O que foi conferido, e o que NÃO foi

Conferido no navegador, nas seis telas, nos dois temas, com massa: Início, Lançamentos,
Faturas, Investimentos, Fiscal e Ajustes. No estreito (iframe de 390px, que é o método que
esta base já registrou como o confiável): barra inferior 60px, alvo 59px, `top-nav` fora do
DOM visível, **zero rolagem horizontal** e nenhum elemento mais largo que a viewport.

⚠️ **A MASSA FOI SERVIDA POR UM STUB DE `fetch` NO NAVEGADOR, não pela API.** Nenhuma
conta foi criada e **não há usuário órfão desta rodada** — ao contrário das quatro
anteriores. O preço é que os caminhos de ERRO e de cold start não foram exercitados, e que
os dados eram meus: o que a passada prova é forma, contraste e layout, não contrato.

## Marca e cor

Duas paletas, e a separação é regra: **marca e semântica não se misturam**.
Marinho (`--brand-base`, `--brand-mid`) e âmbar (`--brand-apex`) identificam o
produto; verde e vermelho só aparecem quando um número é positivo ou negativo.
Se a marca fosse verde, todo número positivo pareceria cromo e o verde perderia
força como sinal.

- **Nenhum dado consome `--brand-*`.** O âmbar em especial vive em dois lugares,
  ambos cromo: a faixa do topo do símbolo e a barra do item ativo da navegação.
- **O botão principal NÃO é âmbar**, e a razão é medida: no tema escuro o âmbar
  está a ΔE76 10.7 do laranja da classe cripto, com o piso da paleta categórica
  em 25.6 — cromo e dado ficariam na mesma cor. Como fundo, o âmbar ainda exige
  rótulo escuro (branco dá 3.04 no claro). O primário segue `#2b3e91`.
- **A marca é aplicada inline** (`app-brand-logo`), nunca por `<img>`: dentro de
  `<img>` o SVG é documento isolado, as variáveis do tema não atravessam e a
  palavra cai no marinho — 1.33:1 sobre a página escura.
- **A palavra do lockup é Georgia, por decisão.** Instrument Serif nunca esteve
  embarcada. Ver `docs/aloca-marca.html`, que também registra que a paleta
  semântica de identidade dele diverge da do app (o "Atenção" de lá reprova em
  AA sobre o papel daqui).

Ao mexer em qualquer cor, refazer a conta de contraste antes — é o que está
escrito em `shared/styles/_tokens.scss`, e vale para as duas paletas.

### A LAVAGEM DE FUNDO É PRESA AO ORÇAMENTO DE SEPARAÇÃO DO CARTÃO

O protótipo (`design/`) pinta a página com uma lavagem de gradientes. Medindo a
captura renderizada, a página dele vai de **L\* 19,78 no topo a 6,38 na base —
amplitude 13,40**, mais que o dobro do degrau página→cartão inteiro deste app
(+6,07).

⚠️ **Ela só funciona lá porque o cartão do protótipo é TRANSLÚCIDO** e flutua
junto com o fundo (medido: L\* 21,39 no topo, 11,24 no meio). Ele não separa
por cor própria. **Com cartão OPACO, que é o que este app usa, a mesma lavagem
faz a separação CRUZAR O ZERO:**

| lavagem do protótipo sob cartão opaco `#18233b` | ΔL\*      |                                        |
| ----------------------------------------------- | --------- | -------------------------------------- |
| topo `#182d61`                                  | **−5,88** | o cartão fica mais ESCURO que a página |
| meio `#132142`                                  | **+0,55** | **1,014:1 — o cartão desaparece**      |
| base `#0c1424`                                  | +7,52     |                                        |

É a falha das superfícies neutras antigas de novo, com a borda carregando a
separação sozinha. Por isso **a amplitude daqui é derivada, não escolhida**: a
página só passeia dentro da faixa que mantém o cartão separado dela. Medido no
navegador depois de aplicada: **2,79 L\* no escuro** (previsto 3,05, teto 3,54)
e **2,11 no claro**, com a separação em +7,01 e +4,51.

⚠️ **UM RADIAL, NÃO TRÊS.** O linear já consome parte do orçamento e sobra ~1,1
L\* para o brilho; qualquer par de radiais do protótipo se SOMA onde eles se
cruzam e estoura o teto — o par mais fraco testado (0,05 + 0,04) leva o pico a
L\* 10,29. **O composto é o que conta**, e medir linear e radial em separado é o
erro que os alfas baixos existem para impedir.

⚠️ **NO CLARO NÃO HÁ RADIAL NENHUM, e não é esquecimento.** O cartão é
`#ffffff`, **L\* 100 — teto absoluto, sem headroom acima**, então a lavagem só
pode ESCURECER e o risco nunca é contraste: é a página deixar de ler como papel.
Um radial marinho a 5% derruba `--text-muted` para exatamente **4,50:1**, o fio
da navalha do AA. E o radial ÂMBAR do protótipo sai por medição: âmbar a 14%
**clareia +8,03 L\*** sobre a base escura (lê como luz) e **escurece −4,87**
sobre o papel, chegando em `#eee5d5` — mancha, não iluminação. Mesma tinta,
gesto oposto; papel não emite.

A lavagem é **fixa à JANELA** (`body::before` com `position: fixed`), não ao
documento: rolando junto, o gradiente esticaria numa página longa e a queda por
tela deixaria de ser a medida — e o orçamento é por tela, porque é ali que o
olho compara o cartão com o fundo atrás dele. Não é
`background-attachment: fixed`, que repinta a cada quadro no WebKit.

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

### O VIDRO FICOU FORA — mas o argumento que o recusa hoje é OUTRO

> ⚠️ **REVOGADA EM 03/09/2026.** O vidro ENTROU, junto com a lavagem, e os números
> desta seção foram refeitos — ver "A RODADA DO VIDRO". O que está abaixo fica como
> registro do raciocínio de então, inclusive do erro dele: o custo do
> `backdrop-filter` é proporcional à área VISÍVEL, não à altura do cartão, e a tabela
> de áreas por tela media a coisa errada.

Fechado em 02/09/2026, depois de medir as três opções. Três coisas se perdem
se não ficarem escritas.

**1. A RECUSA ORIGINAL CAIU.** Na rodada 0 eu recusei o vidro pela
INDETERMINAÇÃO: o cartão do protótipo varia **11,38 L\*** conforme a posição na
página, porque ele é translúcido sobre uma lavagem de amplitude 28. Medido de
novo contra a lavagem CONTIDA que está no ar, a indeterminação seria **0,97
L\*** — abaixo do limiar de percepção. **Aquele argumento não sustenta mais
nada**, e quem reabrir esta decisão não deve usá-lo.

O que sustenta o opaco hoje é outra coisa, que só apareceu ao medir:

| tela                       | cards | área somada | **em viewports** | maior card  |
| -------------------------- | ----- | ----------- | ---------------- | ----------- |
| **Lançamentos, 68 linhas** | 1     | 5,17 Mpx    | **3,41×**        | **3.944px** |
| Faturas                    | 3     | 0,94 Mpx    | 0,62×            | 557px       |
| Investimentos              | 3     | 0,83 Mpx    | 0,54×            | 301px       |
| Início                     | 4     | 0,61 Mpx    | 0,40×            | 283px       |
| Fiscal                     | 3     | 0,49 Mpx    | 0,32×            | 229px       |

**Lançamentos é UM card de 3.944px — 3,4 vezes a área da viewport**, e ele
cresce com o número de lançamentos: hoje 68, ano que vem 800.
`backdrop-filter` obriga o compositor a recalcular o desfoque dessa superfície
inteira. **O custo não é constante: é proporcional ao dado**, e a tela que mais
cresce é a que mais custaria. Num app de conferir número, rolagem travada
decide sozinha.

⚠️ **O FPS NÃO FOI MEDIDO, e não por falta de tentativa.** Sob automação a aba
fica com `visibilityState: "hidden"` e `requestAnimationFrame` não dispara —
sem quadros não há FPS. A tabela acima é medição ESTRUTURAL, não de
desempenho. Quem quiser o número precisa de janela com foco real.

**2. O `--border-strong` a 1,76:1 no vidro é HERANÇA, não custo dele.**

|                            |               |
| -------------------------- | ------------- |
| documentado no `CLAUDE.md` | 1,73:1        |
| opaco de hoje              | **2,02:1**    |
| vidro                      | 1,76 a 1,81:1 |

O vidro devolveria o filete ao patamar **já documentado e defendido**; o que o
opaco tem é uma melhora ACIDENTAL, que veio da troca de superfície e nunca foi
decidida. Não conta contra o vidro.

**3. LAVAGEM INTENSA E VIDRO SÃO UMA PEÇA SÓ, e tratá-las como duas foi o
erro estrutural desta sequência.**

Com a lavagem contida, o vidro quase não aparece — não há gradiente forte atrás
para desfocar. **O efeito do redesign vem da lavagem, e o vidro só a revela.**
Vidro sem lavagem intensa é custo sem ganho; lavagem intensa sem vidro devolve
a indeterminação, porque o cartão opaco não acompanha o fundo.

⚠️ **É a explicação de por que SEIS das sete decisões, cada uma defensável
sozinha, não produziram o visual do protótipo.** Eu as avaliei uma a uma e
elas se sustentam uma a uma; o que não medi foi o EFEITO ACUMULADO, e neste
par ele não é aditivo — é multiplicativo. Se um dia o pacote for retomado, o
começo é medir os dois JUNTOS, com a compensação vindo da sombra e da borda em
vez da luminância.

### ÂMBAR EM CROMO ENTRA NO ESCURO — E NÃO CABE NO CLARO

A recusa do âmbar tinha DUAS metades, e só uma era medida. Âmbar em **dado**
segue recusado, com a medição da rampa (dois pares abaixo do piso). Âmbar em
**cromo** — carimbo, link, chip ativo, botão — era extensão do mesmo argumento,
feita por mim **sem medir**. Medido em 02/09/2026, ele entra no escuro.

| uso, tema escuro                   | contraste            |
| ---------------------------------- | -------------------- |
| carimbo                            | 12,37:1              |
| link                               | 12,37:1              |
| chip ativo (texto sobre fundo 18%) | 9,57:1               |
| borda do chip                      | 3,20:1 (gráfico)     |
| botão cheio, rótulo `#101c33`      | 5,58:1 no pior ponto |

⚠️ **MAS NÃO COM O ÂMBAR DO REDESIGN.** `--amber-200 #eec98f` está a **ΔE76
24,0 de `--class-cripto`**, abaixo do piso de 25,6 — e os dois convivem no
MESMO card em Investimentos, com o carimbo "Patrimônio · a mercado" a
centímetros do ponto laranja da classe Cripto. É exatamente onde cromo esbarra
em dado. `--amber-100 #f7e2c1` fica a **39,8 do cripto e 44,7 do warning**: o
cromo clareia até sair do alcance do dado laranja, e é essa a linha.

**O BOTÃO PRIMÁRIO É CHEIO, e o redesign o desenha CONTORNADO.** A divergência
é medida, e a razão é de arquitetura de informação — não de cor.

O `.btn--accent` dele tem borda 55% e fundo 14%, que são **exatamente os
valores do chip ativo**: medido, os dois ficam a **ΔE76 4,1** um do outro. Isso
não é problema LÁ porque **o redesign nunca põe os dois na mesma tela** —
Início tem botão de acento e zero chips; Lançamentos e Faturas têm chips e zero
botões de acento. Ele evita a colisão pela IA, não pelo desenho.

⚠️ **O APP PÕE OS DOIS JUNTOS**: "Novo lançamento" fica acima da régua de chips
em Lançamentos, e "Pagar fatura" convive com as pílulas de mês em Faturas.
Portar o contornado literalmente faria AÇÃO e FILTRO ATIVO virarem o mesmo
elemento a poucos pixels de distância.

Cheio, o botão fica a **ΔE 70,0 do chip**, com o rótulo a **6,14:1** no pior
ponto do gradiente. É a mesma cápsula da navegação ativa, pela mesma razão:
superfície de acento marca ESCOLHA, não estado de filtro.

⚠️ Ele é **SUPERFÍCIE, não texto**, e por isso não cai na regra do âmbar em
dado. Um fundo âmbar não se confunde com um NÚMERO âmbar — o número é tinta
sobre o cartão, e a distância do `--class-cripto` (ΔE 14,7 no pior ponto) só
importaria se os dois fossem tinta.

⚠️ **NO CLARO NÃO HÁ ESPAÇO PARA ÂMBAR, E ISSO NÃO É ESCOLHA — É AUSÊNCIA DE
ESPAÇO.** Registrado com o número para ninguém tentar de novo daqui a seis
meses achando que foi falta de vontade.

O redesign não tem tema claro. Sobre papel, o âmbar dele dá **1,26 a 3,04:1** —
reprova como texto. Um âmbar legível precisa ser escuro, e aí todos colidem
com `--warning`:

| candidato | contraste s/ branco | ΔE de `--warning` `#8a5200` |
| --------- | ------------------- | --------------------------- |
| `#8a5200` | 6,39:1              | **0,0 — é o mesmo hex**     |
| `#7d5218` | 6,79:1              | 11,5                        |
| `#6d4a15` | 7,95:1              | **16,9 — o melhor caso**    |

**Todo âmbar legível sobre papel colide com o âmbar de aviso**, e o melhor caso
fica em ΔE 16,9, bem abaixo do piso de 25,6. As três saídas eram: divergir por
tema, trocar o `--warning` de família, ou aceitar a colisão. Ficou a primeira —
**é a única que não sacrifica um sinal semântico para ganhar cromo**.

Por isso existe `--chrome-accent`, e ele DIVERGE ENTRE OS TEMAS de propósito:
âmbar no escuro, carimbo azul no claro. Divergir por tema tem precedente aqui —
`--surface-nav` é o cartão no claro e a página no escuro, também por decisão.

### As superfícies escuras são MARINHAS desde a rodada de sistema

Elas eram neutras (`#0f1116` / `#171a21` / `#1e222b`) e passaram a
`#0e1729` / `#18233b` / `#212c46`. Não é gosto: é a separação de camada, que no
neutro dependia inteiramente da borda.

| degrau página→cartão                    | contraste   | ΔL\*      | ΔE76     |
| --------------------------------------- | ----------- | --------- | -------- |
| neutro (antes)                          | 1.085:1     | +4.18     | 4.66     |
| **marinho (hoje)**                      | **1.144:1** | **+6.07** | **7.03** |
| marinho do redesign `#101c33`/`#1b2a4a` | 1.195:1     | +6.98     | 8.75     |

⚠️ **NÃO é o marinho do redesign, e os dois motivos são medidos.** `#1b2a4a` **é**
o `--brand-base` do tema CLARO — ΔE76 0,00, o mesmo hex. Os dois nunca coexistem
(no escuro a marca é `#f4f5f7`, 13,04:1 sobre aquele fundo), então não há colisão
em TELA; a colisão é de tabela de token, com o mesmo valor significando "marca"
num tema e "superfície" no outro. E o marinho do redesign é mais claro (cartão
L\* 17,38) e cobra ~1,5 ponto de contraste em TODO token; `#18233b` (L\* 13,90)
captura 87% do ganho por metade do custo, a ΔE76 6,17 do hex da marca.

Os 14 tokens foram remedidos contra os três fundos novos e **todos passam AA como
texto**, não só como elemento gráfico. Pior caso: `--text-muted` a 5,32:1 sobre o
afundado (era 6,67:1 no cartão neutro).

### A razão da sombra estava certa sobre o fundo antigo, e deixou de valer

`_tokens.scss` afirmava que "as sombras encolhem porque sombra some em fundo
escuro — quem separa camada ali é a borda". Medido:

| sombra preta 45% sobre               | ΔL\*      | contraste |
| ------------------------------------ | --------- | --------- |
| `#0f1116` (L\* 5.06, o fundo antigo) | +1.12     | 1.054:1   |
| `#0e1729` (L\* 7.82, o fundo novo)   | **+4.20** | 1.086:1   |
| `#0d1e3a` (L\* 10.41, o do redesign) | +4.53     | 1.097:1   |

**Ela sumia porque a página era quase PRETA, não porque era escura**: abaixo de
L\* ~5 não há para onde descer. A afirmação era verdadeira sobre o fundo que
tinha e é falsa sobre o novo. Hoje a profundidade tem três dispositivos, nesta
ordem: o degrau de luminância, a sombra (`--shadow-md` basta — nada de 46px) e a
borda. Os valores das sombras não mudaram; o que mudou é que agora eles fazem
alguma coisa.

### O âmbar não rotula dado, e agora existe o número que diz por quê

O piso de distância perceptual da paleta categórica é ΔE76 25,6. Medido contra
ele, o âmbar da marca reprova em dois pares — e é isto, não preferência, que
proíbe `--brand-*` de tocar em dado:

| par                                               | ΔE76      |                |
| ------------------------------------------------- | --------- | -------------- |
| `--brand-apex #e0a245` × `--warning #f5c451`      | **15.09** | abaixo do piso |
| `--brand-apex #e0a245` × `--class-cripto #f5a04f` | **10.69** | abaixo do piso |
| `--brand-apex #c8862a` (claro) × `--warning`      | 24.36     | abaixo do piso |
| `--brand-apex #c8862a` (claro) × `--class-cripto` | 13.77     | abaixo do piso |

O `#e0a245` do escuro é o pior caso nos dois, e mesmo assim fica: ele nunca
aparece ao lado de dado. É por isso que a rampa de âmbar do redesign — quatro
classes de ativo e seis categorias de gasto tiradas de `accent-300…700` — foi
recusada inteira.

⚠️ **`--positive` e `--class-renda-fixa` são o MESMO hex, nos dois temas** —
`#0f6c4a` no claro, `#5ddaa4` no escuro, ΔE76 0,00. Achado de passagem na
remedição, anterior a esta rodada. A consequência é que um selo de classe "Renda
fixa" e um valor positivo têm exatamente a mesma cor, e num bloco de renda fixa
os dois convivem. Não foi mexido: separar os dois é decisão de paleta, e a
informação sobrevive sem cor (o selo escreve o nome da classe, e o
`app-signed-value` escreve a palavra).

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

### ESTILO DE COMPONENTE MORA EM `.scss`, e agora há guarda

As duas varreduras de estilo — `figure-face` e `spacing-grid` — leem `.scss` do
disco. A consequência não estava escrita em lugar nenhum: **estilo declarado
inline no `.ts` é invisível para as duas**. Um componente com `styles:` não é
acusado por nada — não porque esteja certo, mas porque ninguém olha.

O caso era o pior possível: **`money.component`, que renderiza TODO dinheiro do
app**, ficou inline enquanto os outros 49 usavam `styleUrl`. Movido, as guardas
**não acusaram nada** — as regras dele estavam limpas (`display: inline` e a
moeda rebaixada, sem `tabular-nums` à mão e sem espaçamento fora da grade). O
defeito nunca foi o conteúdo; era o app ter um lugar onde a regra podia ser
escrita sem ser vista.

`estilo-em-scss.spec.ts` fecha a classe cobrando a FORMA: nenhum componente
declara `styles:`. Enquanto isso valer, as outras duas cobrem o app inteiro. O
mutante que devolve o `money` ao inline derruba dois testes.

### VARREDURA QUE NÃO FOI TESTADA CONTRA UM CASO QUE ELA DEVERIA PEGAR NÃO PROVA NADA

Terceira vez nesta sequência, e as três têm a mesma forma: a varredura roda,
volta VERDE, e o verde é lido como "não há ocorrência" quando significa "não
procurei ali".

1. **`copy.spec` só lia `.html`** — texto escrito no `.ts` do componente
   passava inteiro.
2. **`user-facing-text` (na API) só pegaria services** — mensagem montada em
   outra camada não era vista.
3. **`figure-face` começava em `src/app/`** — a regra do `styles.scss` da raiz
   ficava fora, e o teste afirmava que não havia nenhuma.

E uma quarta, na varredura de TELA desta rodada, que é a mais instrutiva
porque errou duas vezes seguidas: o predicado casava o texto de ELEMENTOS
FOLHA. Valor com sinal vive dentro de `app-signed-value`, cuja célula carrega
um rótulo oculto (`+ R$ 7.200,00 receita`), então nenhuma célula de dinheiro
da tabela casava — a varredura dizia "1 figura" numa tela com 24. Corrigido o
sinal, ainda dizia 2: o certo era andar por NÓ DE TEXTO
(`createTreeWalker(SHOW_TEXT)`) e subir ao pai, e aí apareceram 15 — com dois
casos novos junto.

**A regra que sai disso: antes de confiar numa varredura, dê a ela um caso
que ela DEVE pegar e confirme que ela reprova.** Vale para teste de fonte,
para varredura de texto e para qualquer asserção sobre "não existe nenhum".
Uma varredura sem esse controle mede o próprio alcance, não o código.

**A REGRA FOI APLICADA ÀS DUAS GUARDAS DE `.scss`, e o resultado é a prova.**
Antes de a migração do redesign começar, cada uma recebeu o caso que ela deve
pegar, e o mutante correspondente foi rodado para confirmar que ela reprova:

| guarda              | controle acrescentado                    | mutante que ele mata           |
| ------------------- | ---------------------------------------- | ------------------------------ |
| `spacing-grid.spec` | `padding: 11px` e `padding: 11px 18px`   | a varredura entender só `rem`  |
| `figure-face.spec`  | um `tabular-nums` solto, em duas grafias | o predicado não casar com nada |

O `spacing-grid` já tinha autoteste, mas **só em `rem`** — uma varredura cega a
`px` passaria por ele de olhos fechados, e `11px` é o valor mais frequente fora
da grade no material que está entrando (38 ocorrências). O `figure-face` não
tinha autoteste nenhum: o predicado vivia embutido num `filter` e foi extraído
para `declaraFaceAMao()` só para poder ser exercitado.

⚠️ **Sob os dois mutantes, os testes de AUSÊNCIA continuaram VERDES.** Foram só
os dois controles que caíram. É a demonstração direta de que
`expect(infratores).toEqual([])`, sozinho, não prova nada — e de que o autoteste
não é zelo, é o que separa "não há ocorrência" de "não procurei ali".

⚠️ **E o corolário desagradável: a guarda `figure-face` não alcança o defeito
mais provável.** Ela recusa o idioma escrito ERRADO; o que a produção mostrou
foram três slots que não escreviam idioma NENHUM — a fatura da Início, o valor
de pagamento em Faturas e o rótulo do topo do eixo do gráfico. Dinheiro sem
classe e sem regra não deixa rastro em fonte nenhuma. **Quem pega essa classe
é a varredura de tela por nó de texto, contra a produção com dado**, e ela não
roda em CI.

**DECISÃO EM ABERTO — dinheiro dentro de FRASE.** Medido: `1/12 · plano de
R$ 1.200,00` sai em Archivo ao lado da célula de valor em Plex. Como a fonte
não tem letra, aplicar a face ali renderiza só os dígitos em Plex e o resto em
Archivo — que é o comportamento desejado da pilha, mas muda uma dúzia de
frases pelo app. Fica declarado, não corrigido: é decisão de escala (o número
troca de face dentro de uma frase?), não conserto.

**DECISÃO EM ABERTO — data.** A coluna `Venc.` de Lançamentos está em Archivo
e o ANO do seletor de mês está em Plex. Data não é quantidade medida, mas as
duas hoje divergem.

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

### A guarda do posto, e por que ela cobra AUSÊNCIA

`shared/testing/figure-guard.ts`, chamada DENTRO do helper de render de nove
specs — cobre toda renderização deles, não um caso escolhido a dedo:

- **`figurasSemIdioma`**: dinheiro renderizado fora de qualquer slot de figura.
- **`figurasSobrescritas`**: elemento com o posto cujo corpo foi decidido por
  regra de componente.

Ela funciona no jsdom por duas medições, e as duas contrariam o que estava
escrito aqui antes: **estilo de componente É aplicado** (`.fig{font-size:22px}`
computa `22px`) e **herança de `font-size` NÃO propaga** (filho sem regra
própria computa `''` mesmo com o pai declarando 28px). A segunda é o que torna
a asserção exata — zero falso positivo por ancestral. O que o jsdom não faz é
resolver `var()`, e por isso a guarda pergunta "há declaração?", não "qual
valor?".

**O idioma precisou virar CLASSE NO TEMPLATE para isso funcionar.** Os quinze
slots que viviam como `@include fig.figura` no `.scss` do componente viraram
`ui-figure-inline` na marcação: dinheiro cuja face vem de regra de componente
não deixa rastro que se possa varrer, e foi exatamente por isso que os três
casos da Início e de Faturas passaram.

⚠️ **A GUARDA SÓ VÊ O QUE O FIXTURE DESENHA, e isso mordeu DUAS VEZES na
rodada em que ela nasceu.** A frase de transferência do bloco do mês e a
decomposição do saldo em Ajustes › Contas ficaram sem face, e quem as achou foi
a varredura da PRODUÇÃO — o spec do mês nunca mandava `transfers`, e o de
contas devolvia lista vazia, então nenhuma das duas era renderizada. Cada uma
ganhou o caso que faltava. **Guarda ligada não substitui a passada de tela com
dado real; ela transforma o que a tela achou em regressão que não volta.**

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

### A SUPERFÍCIE É UMA SÓ, e o acolchoamento é inalcançável de fora

O app tinha **dois cartões**: o `<app-card>` (60 usos) e um `section.block`
repetido em seis componentes. O resultado, medido na produção, eram **três
acolchoamentos na mesma coluna da Início** — 20/24 no patrimônio, 17,6/22,4 no
mês e na atenção, e **ZERO no saldo**, que tinha `class="block"` sem regra
nenhuma em lugar nenhum: o primeiro número do app renderizava sem borda, sem
fundo e sem raio.

Hoje o cartão é `<app-card>`, e **isso é garantia estrutural, medida**: um pai
que escreve `.ui-card { padding: 99px }` ou `app-card .ui-card { … }` não
alcança nada (computa `''`), porque o atributo de encapsulamento não casa com
seletor de fora. Só `app-card { padding }` pega — e isso é acolchoamento EM
VOLTA do cartão, propriedade de outro elemento. É a mesma garantia registrada
como o caminho certo para o posto do número, disponível aqui de graça porque o
componente já existia.

**Realce é do cartão, não da tela.** O ladrilho "você precisa pagar" do Fiscal
desenhava borda e fundo próprios; virou `tone="primary"` na superfície
compartilhada. Quem precisar de um cartão diferente pede um tom, não refaz a
caixa — refazer a caixa é literalmente o que criou o segundo cartão.

### GUARDA VERDE SOBRE 10 DE 54 COMPONENTES FOI LIDA COMO GUARDA VERDE SOBRE O APP

É a sétima ocorrência da forma registrada em "varredura que não foi testada", e
a maior de todas — porque as seis anteriores eram uma varredura cega a um
lugar, e esta era cega a 44 de 54.

Levantamento de 01/09/2026:

|                                  |                                                        |
| -------------------------------- | ------------------------------------------------------ |
| componentes com template         | **54**                                                 |
| specs no total                   | 65                                                     |
| specs que LIGAM alguma guarda    | **12**, das quais 2 são os testes das próprias guardas |
| **telas efetivamente guardadas** | **10**                                                 |

⚠️ **A pergunta certa não é "tem spec irmão" — é "é renderizado sob guarda".**
As duas divergem nos dois sentidos: `positions.component` não tem spec com o
nome dele e é coberto por `positions-market.spec`; `budget.component` tem tela
roteada, dinheiro e caixa própria e não aparecia em spec NENHUM — o seletor
`app-budget` não existe em template algum, então não havia nem cobertura
acidental.

Ao ligar as guardas nos oito componentes que faltavam, elas acusaram **sete
infrações em dois deles** — `budget` (1) e `compound` (5 superfícies + 1 posto
sobrescrito) —, e `fiscal`, `new-investment` e os quatro primitivos vieram
limpos. As sete eram o mesmo dialeto anterior ao `<app-card>`:
`padding: 1rem 1.25rem` com `border-radius: 12px` literal. Varrido o app, ele
existia em exatamente três arquivos: os dois mais o relatório anual, corrigido
na rodada anterior.

### A QUARTA ISENÇÃO DA GUARDA ERA NOMINAL, E ESCONDEU UM CARTÃO EM DEZ TELAS

`card-guard` tinha um `ehVocabularioCompartilhado` que isentava qualquer
elemento com classe começada em `ui-`. **Foi removido.**

As três isenções que ficaram respondem _por que este elemento não é acusável_:
ele mora em outro componente, é um controle de formulário, ou é uma caixa de
recado. São propriedades verificáveis do elemento. A do prefixo respondia
_porque tem o nome certo_ — e era a única que um autor podia conceder a si
mesmo escrevendo duas letras.

O preço foi medido: `.ui-empty` desenhava
`padding: var(--space-10) var(--space-6)`, borda tracejada, raio e
`--surface-card`. Um cartão, com acolchoamento maior que o do `<app-card>`, em
**dez telas** — e num ponto cego perfeito, porque no spec de cada uma das dez
ele caía na isenção de "mora em outro componente", e no spec dele próprio caía
na do prefixo. Hoje é o tom `empty` do cartão: o tracejado e o respiro são
propriedade da VARIANTE, e a caixa continua sendo uma só.

A remoção acusou exatamente dois elementos — o `.ui-empty` e o caso de teste da
própria guarda, que passava pela razão errada (tinha `ui-` e não tinha `role`).
O caso ganhou `role="status"`, que é a isenção estrutural correta, e ao lado
dele há agora um controle com `ui-` e SEM `role` que a guarda tem que acusar.

### DE QUEM É O ELEMENTO: do ENCAPSULAMENTO, não do nome da tag

A isenção "mora em outro componente" subia procurando ancestral com hífen no
nome, e **isso isentava conteúdo PROJETADO**: uma superfície escrita pela TELA,
colocada dentro de `<app-card>`, era atribuída ao spec do cartão — que não a
escreveu e não pode consertá-la. O buraco era geral, não pontual: desde a
rodada do acolchoamento único o app usa `<app-card>` para tudo, então quase
todo conteúdo de tela é conteúdo projetado.

O Angular já responde a pergunta certa. Medido no jsdom:

```
raiz    <div>            _nghost-a-c1757287728
→       <app-card>       _ngcontent-a-c1757287728  _nghost-a-c3930315851
→       section.ui-card                            _ngcontent-a-c3930315851
→       div.minha        _ngcontent-a-c1757287728   ← o id da RAIZ
```

**Conteúdo projetado carrega o encapsulamento de quem o ESCREVEU.** A isenção
compara o `_ngcontent-*` do elemento com o `_nghost-*` da raiz do fixture.

⚠️ **O atributo só existe quando o componente TEM estilo.** Sem `.scss` não há
id para comparar, e aí vale a heurística antiga — seguro, porque sem estilo
próprio não há superfície própria a acusar.

A correção acusou **quatro elementos em três das doze telas guardadas**: o
`a.option` da porta única (×2, ladrilho com borda dentro de outro cartão — duas
superfícies aninhadas, hoje um `<app-card>` por opção), o `p.exempt` do resgate
(caixa de recado que ganhou o `role="status"` que já lhe faltava para leitor de
tela) e o selo de situação do relatório anual, que era **falso positivo**.

**PÍLULA NÃO É SUPERFÍCIE**, e essa é a quarta isenção — estrutural, ao
contrário da nominal que morreu. O discriminador é o RAIO: `--radius-pill`
(999px) ou `50%` é geometria de rótulo, e nenhum cartão deste app usa raio de
pílula. Trocar o raio para o de cartão devolve o elemento à varredura, que é o
que separa esta isenção da que isentava por nome de classe.

⚠️ **SUPERFÍCIE COM `padding: 0` É INVISÍVEL PARA A GUARDA, e isso é DECISÃO.**
O predicado exige `padding && border-radius` justamente para separar superfície
de pílula: uma superfície tem conteúdo dentro e precisa de respiro; rótulo,
barra de progresso e `skeleton` não têm. Tirar a exigência acusaria o
`skeleton` — que é uma barra cinza — e toda pílula do app, trocando um falso
negativo que não se encontrou na prática por falsos positivos garantidos. O
caso não coberto: cartão que declare `padding: 0` explicitamente. O `is-flush`,
que é esse caso no app, **tem** a regra e continua sendo cartão.

⚠️ **`card.component` ganhou spec, e o motivo é peculiar:** `.ui-card` não era
varrido por guarda nenhuma. Nos specs das telas ele é isento por construção, e
spec próprio não existia — a única superfície que PODE ter fundo, raio e
acolchoamento era a única que ninguém olhava. Não é paradoxo a resolver: o
cartão É a superfície, e a guarda existe para achar quem não é ele. O que
faltava era afirmar o contrato — três tons excludentes, `flush` sem tirar a
caixa, `empty` tracejado.

⚠️ **`card-guard.ts` cobra a AUSÊNCIA**, que é o que seletor nenhum pega:
alguém construir a própria caixa. Roda sobre DOM renderizado, em oito specs,
com três isenções **estruturais**, sem lista a manter:

0. **Controle de formulário, incluindo `<fieldset>` e `<label>` que envolve um
   controle.** `INPUT`/`SELECT`/`TEXTAREA`/`BUTTON` já estavam; `FIELDSET`
   entrou porque a borda dele é o PADRÃO DO NAVEGADOR, não escolha de quem
   escreveu, e o `<label>` porque clicá-lo seleciona o controle que ele contém
   — é o widget desenhado em volta em vez de dentro. Apareceu ao ligar a guarda
   no formulário de renda fixa, onde cada modo de taxa é um `label.choice` com
   contorno. **A verificação é estrutural**: o `<label>` precisa CONTER um
   controle, e há teste exigindo que um `<label>` SOLTO continue sendo acusado.

1. **Elemento dentro de OUTRO componente** — cada spec responde pelo próprio
   DOM. Sem isto, o spec de uma tela acusaria o cartão do `<app-modal>` e o
   botão do `<app-month-picker>` que ela apenas usa.
2. **Controle de formulário** — `input`/`select`/`textarea`/`button` têm
   fundo, borda e raio por natureza.
3. **`role` de `alert`, `status` ou `note`** — caixa de recado não é
   superfície; o aviso vermelho do resgate irreversível é o caso concreto.

### A GRADE DE 4 SOBREVIVEU À OUTRA ESCALA, e o motivo não é limpeza

Medido numa tela da Início antes da migração: **9 valores distintos na grade
(41 ocorrências) e 9 valores distintos FORA dela (27 ocorrências)**. Os de fora
— `0,15 · 0,35 · 0,6 · 0,85 · 1,1 · 1,4 rem` — formavam uma segunda escala
coerente, com passos de ~0,25rem.

A pergunta certa não era qual é mais limpa, e sim **se a escala à mão resolvia
algo que a grade não resolve**. Resposta medida: não. Ela tem o MESMO passo, só
deslocado 0,1rem — não é mais fina e não distingue mais casos. O que ela fazia
era impedir que dois arquivos concordassem sem se copiarem. Custo de eliminá-la,
medido nos cartões: **3 a 8px por cartão**.

`spacing-grid.spec` recusa o resto, com **três isenções que não são
espaçamento** e estão comentadas no código: `-1px` (recorte do
`visually-hidden`), `≤2px` (espessura de fio) e o que está dentro de `calc()`
(o `+5px` é a ALTURA do fio duplo).

⚠️ **A varredura enxerga `px` e `rem`, e mais nada.** Medido depois da
migração, a tela ainda mostra dois valores fora da grade, e nenhum é nosso:
13px é o `calc()` do fio (isenção declarada) e **15px é a margem padrão do
NAVEGADOR no `<ul>`** — `1em` sobre um corpo de 15px. Zerar espaçamento de
agente de usuário é decisão de sistema, não conserto, e não foi feita.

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
  sessão, simulação, conferência de importação. Uma rota de escrita nova, de uma
  feature que ainda não existe, já nasce coberta, e isso é a propriedade: o padrão
  é invalidar.
- **`GET` sai antes de tudo**, e é o que impede o laço — a recarga é uma leitura.
- Cache novo em `core/` implementa `ServerCache` e se registra no construtor;
  `refreshAfterWrite()` é no-op enquanto a lista nunca foi carregada, senão o
  `POST /auth/login` buscaria contas antes de existir sessão.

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

## Não fazer

- Não usar NgRx neste estágio (reavaliar só se o estado ficar genuinamente complexo).
- Não fazer nenhum cálculo financeiro no front — preço médio, IR e projeção são
  responsabilidade exclusiva da API. O front só exibe o que recebe.
- Não converter valores monetários para `number`.
- Não chamar nenhuma API externa diretamente (cotação, câmbio, LLM) — tudo passa
  pelo backend.
- Não commitar chaves ou segredos. A URL da API vai em `environment.ts` /
  `environment.prod.ts`, nunca hardcoded nos componentes.
