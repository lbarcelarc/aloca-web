# A rodada do vidro (03/09/2026) — o registro completo

O `CLAUDE.md` guarda as regras que saíram desta rodada: onde a receita mora, o
que continua OPACO e por quê, e que lavagem e vidro são uma peça só. Este
arquivo guarda os números que as fixaram — as tabelas de separação cartão→página,
os alfas dos halos, os doze contrastes medidos sobre o material nos dois temas —
e a narrativa dos defeitos que a rodada revelou, todos já corrigidos.

Abra antes de mexer no material, nos alfas da lavagem ou em qualquer token que
seja lido SOBRE o vidro: a separação é constante por construção, e é a conta
deste arquivo que diz o que a torna constante.

---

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
