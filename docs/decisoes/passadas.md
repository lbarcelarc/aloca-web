# Passadas de validação com dado real — o registro completo

Como se chegou aqui. Cada passada abriu o app num navegador, com massa de
verdade, e mediu. O que virou REGRA foi para o `CLAUDE.md`; o que está aqui é a
medição que já decidiu — alturas de card, larguras de coluna, razões entre
colunas, os defeitos achados com a história de como apareceram, e o que cada
passada deixou no banco.

Abra este arquivo antes de repetir uma passada, ou quando quiser saber se um
layout já foi medido antes de medi-lo de novo.

---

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

