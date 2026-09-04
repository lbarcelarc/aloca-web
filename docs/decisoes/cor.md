# Marca e cor — o registro completo das medições

**Toda medição de cor deste app está aqui.** O `CLAUDE.md` guarda as regras que
saíram delas; este arquivo guarda os números que as fixaram — tabelas de ΔE76,
de contraste, de luminância da lavagem, e o raciocínio de cada recusa, inclusive
das que foram REVOGADAS depois.

Abra antes de mexer em qualquer cor ou superfície: a conta que decidiu o valor
que você está prestes a trocar está neste arquivo, e é ela que diz o que quebra
se ele mudar.

---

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

