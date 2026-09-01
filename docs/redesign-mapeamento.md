# Rodada 0 — tabela de mapeamento do redesign

> **O protótipo é EXTERNO ao repositório.** Ele é um bundle de 5,3 MB
> (`Aloca_Prototipo_Redesign.html`, feito no Claude Design), com os recursos em
> base64 gzipado dentro de `<script type="__bundler/manifest">`. Não está
> versionado aqui de propósito: peso desse tamanho não pertence ao histórico, e
> tudo o que ele decide já está extraído nas tabelas abaixo — as medições foram
> feitas sobre o arquivo e é delas que as rodadas dependem, não dele.

O redesign não declara token de
espaçamento, de raio nem de escala de tipo: os 216 `font-size`, 370 valores de
espaçamento e 96 `border-radius` são literais inline. Este documento é a
tradução deles para os tokens que já existem, e ele é **normativo** nas rodadas
1 a 6 — uma tela por rodada.

A regra de leitura: **nenhuma linha aqui cria token.** Zero token de
espaçamento novo, zero degrau de tipo novo. Os únicos tokens criados na rodada 0
são os três de ícone (`--icon-sm/md/lg`), porque ícone é escala nova — o app não
tinha nenhum.

`spacing-grid.spec` e `figure-face.spec` ficam ligados durante toda a migração,
e os dois ganharam controle negativo na rodada 0 (ver o fim deste arquivo).

---

## 1. Espaçamento — 225 ocorrências, 15 regras

Medido no redesign: 145 ocorrências na grade de 4 (5 valores) e **225 fora dela
(15 valores)** — 61% do espaçamento. Não é uma segunda escala coerente como a
que o `spacing-grid.spec` eliminou (aquela tinha passo de ~0,25rem); é passo de
1px em quinze posições.

Deslocamento máximo desta tabela: **±2px**.

|   fora | ocorr. | onde vive                                              | destino                                           |   Δ |
| -----: | -----: | ------------------------------------------------------ | ------------------------------------------------- | --: |
|  **1** |     29 | `gap` de pilha rótulo/valor (`flex-direction: column`) | **não é espaçamento** → `line-height`, `gap: 0`   |  −1 |
|  **2** |      5 | `gap` fino; `padding` de pílula                        | `0` (gap) / `--space-1` 4px (padding)             |  ±2 |
|  **3** |     10 | segmentos de barra empilhada; `padding` de pílula      | `--space-1` 4px                                   |  +1 |
|  **5** |      9 | `margin-top` de legenda; `gap`                         | `--space-1` 4px                                   |  −1 |
|  **6** |     12 | `padding` de pílula; `margin-top`                      | `--space-2` 8px (padding) / `--space-1` 4px (gap) |  ±2 |
|  **7** |     14 | `gap` de chips                                         | `--space-2` 8px                                   |  +1 |
|  **9** |      5 | `gap`; `padding` de pílula                             | `--space-2` 8px                                   |  −1 |
| **10** |     13 | `padding` vertical de linha de lista                   | `--space-3` 12px                                  |  +2 |
| **11** |     38 | `gap` ícone↔texto (22×); `padding` de linha (16×)      | `--space-3` 12px                                  |  +1 |
| **13** |     10 | `padding` de linha; `margin-top`                       | `--space-3` 12px                                  |  −1 |
| **14** |     31 | `padding` de cartão e de linha                         | `--space-4` 16px                                  |  +2 |
| **15** |     11 | `padding` de mini-cartão                               | `--space-4` 16px                                  |  +1 |
| **18** |     32 | `padding` de cartão (mobile)                           | `--space-4` 16px                                  |  −2 |
| **22** |      5 | `padding` de cartão (desktop)                          | `--space-5` 20px                                  |  −2 |
| **30** |      1 | `padding-bottom` do `<main>`                           | `--space-8` 32px                                  |  +2 |

### A regra do `gap: 1px` é a única que não é aritmética, e é a mais importante

Vinte e nove vezes o redesign usa `gap` para apertar um rótulo contra o valor
logo abaixo. **Isso não é espaçamento — é entrelinha**, e o conserto é
`line-height`. Convertê-lo ao valor de grade mais próximo (4px) afastaria os 29
pares em 3px cada e estragaria o único caso em que o autor tinha razão.

É por isso que esta tabela existe em vez de uma conversão mecânica ao múltiplo
de 4 mais próximo.

### Depois da tabela

Sobram **8 valores** — 0, 4, 8, 12, 16, 20, 24, 32 — que são exatamente
`--space-1` a `--space-8`. As três isenções do `spacing-grid.spec` continuam
valendo e cobrem o resto: `-1px` do `visually-hidden`, `≤2px` de espessura de
fio, e o que está dentro de `calc()`.

---

## 2. Escala de tipo — 24 corpos de texto, 6 postos

Dos 216 `font-size` do redesign, **24 ocorrências são ícone** (`<i class="ph">`
ou o botão que só contém um), em 6 corpos: 13 · 14 · 15 · 17 · 19 · 22. Isso é
escala de ícone, não de texto. Sobram **192 ocorrências de texto em 24 corpos**,
mais 4 `clamp()`.

**A escala precisa de 6 degraus de texto, 3 postos de figura e 3 de ícone.**
Doze ao todo, dos quais só os três de ícone são novos. A escala do app já tem 8
degraus de texto; o redesign exercita 6 — os dois que ele não usa
(`--text-xl` 22px e `--text-3xl` 36px) só aparecem em NÚMEROS, e número não é
texto: é figura, e figura tem posto próprio.

### Texto — a voz da interface, Archivo

| redesign (px)               | ocorr. | posto                  |
| --------------------------- | -----: | ---------------------- |
| 9,5 · 10 · 10,5 · 11 · 11,5 |     59 | `--text-xs` **12px**   |
| 12 · 12,5 · 13              |     67 | `--text-sm` **13px**   |
| 13,5 · 14 · 14,5            |     19 | `--text-base` **15px** |
| 16                          |     17 | `--text-md` **16px**   |
| 17                          |      1 | `--text-lg` **17px**   |
| 26 · 30 (`<h1>`)            |     11 | `--text-2xl` **28px**  |

Os **seis corpos de meio pixel** (9,5 · 10,5 · 11,5 · 12,5 · 13,5 · 14,5) morrem
nas três primeiras linhas. E `12px`/`12,5px` — os dois mais usados do arquivo,
28 ocorrências cada — colapsam num degrau só: meio pixel entre dois rótulos
irmãos não é hierarquia, é ruído de autoria.

### Figura — Plex, os três postos que já existem

O posto é decidido pelo SLOT QUE CARREGA UM VALOR, que é a regra da casa.

| redesign (px)                             | posto          | corpo / peso  |
| ----------------------------------------- | -------------- | ------------- |
| 12,5 · 13,5 · 14,5 · 16 em linha de lista | **corrente**   | herdado / 500 |
| 20 · 22 · 23 · 24 · 26 (total de cartão)  | **fechamento** | 22px / 600    |
| 34 · 36 · 38 + os 4 `clamp()`             | **apurado**    | 36px / 600    |

Os quatro `clamp(30–34px … 40–46px)` viram um posto só. A fluidez por container
query não sobrevive, e é bom que não: `is-apurado` é 36px medido, e há teste que
derruba quem tirar o `!important`.

### Ícone — novo

| redesign (px)                      | posto                |
| ---------------------------------- | -------------------- |
| 13 · 14 · 15 · 17 (caret em linha) | `--icon-sm` **16px** |
| 19 (glifo de cabeçalho de cartão)  | `--icon-md` **20px** |
| 22 (barra de navegação)            | `--icon-lg` **24px** |

### Duas consequências declaradas agora, não depois

1. ~~**O rótulo da barra inferior sobe de 9,5px para 12px.**~~ **DESMENTIDO NA
   RODADA 1, por medição.** O app já usava 13px, acima do piso — os 12px eram o
   piso para os 9,5px do protótipo, não um alvo para descer. E o problema real
   era outro: com a Archivo a 13px/600, "Lançamentos" mede 81,5px e
   "Investimentos" 84,8px contra **77,8px de largura útil já com QUATRO
   colunas** a 375px. O estouro era anterior à quinta coluna. A barra passou a
   abreviar (`Lanç.`, `Invest.`) com o nome inteiro no `aria-label`; o corpo
   ficou em 13px e o alvo, em 56px, nunca esteve abaixo dos 44px.
2. **O `<h1>` deixa de ter dois tamanhos.** O redesign usa 26px no desktop e
   30px no mobile; um `--text-2xl` de 28px atende os dois. Diferença de 4px
   entre larguras que ninguém vê lado a lado não é hierarquia.

**Peso não entra na escala.** O redesign declara `600` 55 vezes e `500` 36 —
quase todo texto é semibold. Peso é posto, e o mixin `figura` deliberadamente
não o fixa: o slot que já decidiu o peso continua decidindo.

---

## 3. Raio

O redesign usa 12 raios (2 · 3 · 4 · 5 · 9 · 10 · 11 · 14 · 18 · 20 · 22 · 999

- `50%`); o app tem 4. **Nenhuma sobreposição além do 999.**

| redesign (px)     | destino                          |
| ----------------- | -------------------------------- |
| 2 · 3 · 4 · 5     | `--radius-sm` 6px                |
| 9 · 10 · 11       | `--radius-md` 8px                |
| 14 · 18 · 20 · 22 | `--radius-lg` 12px               |
| 999               | `--radius-pill`                  |
| `50%`             | fica — círculo é forma, não raio |

O cartão do redesign é 22px e o do app é 12px. A diferença é visível e é
deliberada: raio grande é a assinatura do vidro, e o vidro não entrou.

---

## 4. O que NÃO atravessa

- **`backdrop-filter` e a sombra de 46px.** O cartão do redesign é
  `rgba(15,29,54,0.62)` sobre um gradiente, e por isso **não tem uma cor**:
  medido, ΔL* 11,38 e ΔE76 18,26 entre a instância mais clara e a mais escura
  da MESMA página. Consequência: o mesmo token reprova AA num cartão e passa no
  outro por posição no grid (`neutral-600` 4,46…5,99; `accent-500` 4,29…5,77).
  Contraste vira função do scroll, e não há asserção que afirme uma faixa.
- **A rampa de âmbar como paleta categórica.** As quatro classes de ativo e as
  seis categorias de gasto saíam de `accent-300…700` — degraus do mesmo âmbar,
  abaixo do piso de ΔE76 25,6 por construção, e colidindo com a marca. O
  `neutral-700` `#3f4c68` como segmento de gráfico dá 1,95:1, abaixo do mínimo
  de 3:1 de elemento não textual.
- **Ganho em âmbar e perda em cinza.** Contraria "nenhum dado consome
  `--brand-*`", e o cinza silencia a perda em vez de nomeá-la.
- **`--brand-apex: #c8862a`.** É o âmbar do tema CLARO; sobre o cartão escuro
  fica em 4,67:1, e o app o usa como FUNDO do item ativo, onde o rótulo escuro
  daria 5,58:1 contra os 7,62:1 do `#e0a245`. Fica `#e0a245`.
- **O tema escuro-só.** Ver `_tokens.scss`.

---

## 5. Os dois controles negativos

Antes de confiar nas varreduras nesta migração, cada uma recebeu um caso que ela
DEVE pegar, e foi confirmado por mutação que ela reprova:

| guarda              | controle                                 | mutante que ele mata                           |
| ------------------- | ---------------------------------------- | ---------------------------------------------- |
| `spacing-grid.spec` | `padding: 11px` e `padding: 11px 18px`   | a varredura passar a entender só `rem`         |
| `figure-face.spec`  | um `tabular-nums` solto, em duas grafias | o predicado deixar de casar com qualquer coisa |

**Sob os dois mutantes, os testes de AUSÊNCIA continuaram verdes.** É a
demonstração de que `expect(infratores).toEqual([])`, sozinho, não prova nada —
o modo de falha que já aconteceu seis vezes neste projeto.
