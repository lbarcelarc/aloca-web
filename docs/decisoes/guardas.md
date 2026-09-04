# Guardas de estilo e de superfície — o registro completo

O `CLAUDE.md` guarda o PROCEDIMENTO (dê à guarda um caso que ela deve pegar
antes de confiar nela), o que cada guarda cobra e as isenções com a razão de
cada uma. Este arquivo guarda como se chegou lá: o rol das ocorrências
históricas da mesma forma de defeito, com a história de como cada uma foi
achada, e os levantamentos que fixaram cada decisão.

Abra quando for escrever uma guarda nova, mexer numa isenção, ou quando uma
guarda voltar verde e você quiser saber do que ela é cega.

---

## Guardas de estilo e de superfície — o que elas cobram, e o que elas não veem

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
