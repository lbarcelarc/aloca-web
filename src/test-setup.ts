/**
 * O RELÓGIO DO TESTE É FIXO, E ISSO É CORREÇÃO DE UM DEFEITO MEDIDO.
 *
 * Em 01/09/2026 quatro testes de `transactions.component.spec` amanheceram
 * vermelhos sem que uma linha de código tivesse mudado. A causa não era
 * fixture congelada numa redação antiga — o defeito conhecido desta base —, e
 * sim fixture congelada num CALENDÁRIO:
 *
 *   - o componente cai em `currentMonth()` quando a URL não traz `?month=`;
 *   - o spec nunca põe `?month=` e escreve `2026-08` como "o mês da tela" e
 *     `2026-09`/`2026-10` como "outro mês";
 *   - enquanto a máquina esteve em agosto de 2026, a suíte concordou.
 *
 * Os quatro contam a mesma história em quatro vozes: o que devia estar mudo
 * falava, o que devia falar no plural falou no singular, e o que dependia do
 * botão daquele bloco estourou com `undefined`.
 *
 * ⚠️ O ESTRAGO REAL NÃO É O DIA EM QUE ELES CAEM — é o que vem depois. Falha
 * pré-existente vira ruído de fundo: "já estava vermelho" é exatamente como
 * uma regressão de verdade passa despercebida, e as próximas rodadas de
 * migração dependem de a suíte ser um sinal e não um ruído.
 *
 * Congelar aqui, e não em cada spec, é deliberado: a varredura achou 20 specs
 * citando `2026-08` e DEZ fontes lendo `new Date()`, e nenhum spec do projeto
 * congelava o relógio. Só quatro testes quebraram hoje — os outros não são
 * imunes, são sortudos.
 *
 * A data é 15/08/2026 ao MEIO-DIA local: meio de mês para não esbarrar em
 * virada, e meio-dia para o fuso não puxar a data para o dia anterior
 * (`new Date('2026-08-15')` é meia-noite UTC, que em UTC-3 é 14/08).
 *
 * Só `Date` é falsificado. `setTimeout` e companhia ficam reais — o Angular
 * depende deles, e falsificá-los penduraria a suíte.
 */
import { vi } from 'vitest';

export const AGORA_DO_TESTE = new Date(2026, 7, 15, 12, 0, 0);

/**
 * ⚠️ NO TOPO DO MÓDULO, NÃO DENTRO DE `beforeAll` — e isto custou dois testes
 * novos para ficar claro.
 *
 * Com o congelamento num hook, `transaction-form.component.spec` quebrou: ele
 * calcula `const HOJE = new Date()...` no TOPO do próprio módulo, que roda na
 * importação do arquivo — antes de qualquer hook. O spec via 01/09 (relógio
 * real) e o componente, já dentro do teste, via 15/08 (relógio falso). O
 * vencimento sugerido caía fora do mês e o formulário parava de submeter.
 *
 * `setupFiles` são avaliados ANTES do grafo de módulos de teste, então
 * congelar aqui, em tempo de avaliação, alcança também o topo dos specs.
 */
vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true });
vi.setSystemTime(AGORA_DO_TESTE);

/**
 * ⚠️ **NÃO RESTAURE O RELÓGIO NUM `afterAll`.** Havia um aqui, e ele era o
 * próprio defeito de volta, com outra roupa: o hook roda ao fim de CADA
 * arquivo, e o worker é reaproveitado entre arquivos sem reavaliar o setup.
 * O primeiro arquivo a terminar descongelava o relógio para todos os
 * seguintes, e o resultado passava a depender da ORDEM em que a suíte roda —
 * medido: `test-setup.spec` passou numa rodada e caiu na seguinte, sem
 * nenhuma mudança, com deriva de 17 dias (o intervalo até a data real).
 *
 * O processo de teste não tem nada a restaurar para: ele termina. Congelar
 * uma vez, em tempo de avaliação, e não desfazer.
 */

/**
 * ⚠️ **O TETO DE TEMPO NÃO MORA AQUI, E TENTAR PÔ-LO AQUI NÃO FUNCIONA.**
 *
 * O caminho óbvio é `vi.setConfig({ testTimeout })` neste arquivo, ao lado do
 * relógio. **Medido em 04/09/2026: não tem efeito nenhum.** Duas sondas de 6s,
 * em arquivos diferentes, continuaram estourando com "Test timed out in
 * 5000ms" — o topo do setup é avaliado FORA do contexto de um teste (e, com
 * `isolate: false`, uma vez por worker), então não há configuração de arquivo
 * para alterar ainda.
 *
 * Quem carrega o teto é `vitest-base.config.ts`, apontado pelo
 * `runnerConfig` em `angular.json`. As mesmas duas sondas passam com ele.
 * Ver a guarda em `test-setup.spec.ts`.
 */
