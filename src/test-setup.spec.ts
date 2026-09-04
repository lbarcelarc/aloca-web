/**
 * A GUARDA DO RELÓGIO FIXO.
 *
 * O congelamento vive em `angular.json` (`test.options.setupFiles`), que é
 * configuração — e configuração some sem deixar rastro em código. Sem este
 * arquivo, apagar aquela linha devolveria a suíte dependente do calendário e
 * ninguém saberia até um teste amanhecer vermelho num primeiro dia de mês.
 *
 * É o mesmo raciocínio dos controles negativos das varreduras de `.scss`: o
 * que garante uma propriedade não é ela estar escrita, é haver um teste que
 * cai quando ela sai.
 */
import { describe, it, expect } from 'vitest';
import { AGORA_DO_TESTE } from './test-setup';
import { currentMonth } from './app/shared/format/month';

describe('o relógio da suíte', () => {
  it('está congelado — senão o resultado do teste depende do dia em que ele roda', () => {
    /**
     * A asserção é sobre o DIA, não sobre o milissegundo, e a diferença é
     * `shouldAdvanceTime: true`: o relógio PARTE do ponto congelado e anda com
     * o tempo real dali em diante. Medido, a deriva foi de 80ms numa rodada.
     *
     * Andar é o comportamento desejado — código que mede duração
     * (`performance.now()`, um timeout que compara instantes) continua
     * funcionando. Travar o milissegundo tornaria este teste flocado por
     * construção, que é o oposto do que ele existe para garantir.
     */
    const deriva = new Date().getTime() - AGORA_DO_TESTE.getTime();
    expect(deriva).toBeGreaterThanOrEqual(0);
    expect(deriva).toBeLessThan(60_000);
  });

  it('congela num mês estável: nem virada de mês, nem fuso puxando para o dia anterior', () => {
    // 15 de agosto ao meio-dia local. `new Date('2026-08-15')` seria meia-noite
    // UTC, que em UTC-3 vira 14/08 — e um spec que escreve "15" falharia por
    // fuso, que é a mesma classe de defeito com outra roupa.
    expect(currentMonth()).toBe('2026-08');
    expect(new Date().getDate()).toBe(15);
    expect(new Date().getHours()).toBe(12);
    expect(new Date().getFullYear()).toBe(2026);
  });

  it('só Date é falso: os temporizadores continuam reais, senão o Angular pendura', async () => {
    const antes = performance.now();
    await new Promise((r) => setTimeout(r, 5));
    expect(performance.now() - antes).toBeGreaterThan(0);
  });
});

/**
 * A GUARDA DO TETO DE TEMPO — e ela existe pelo mesmo motivo da guarda do
 * relógio, uma linha acima: a regra mora em CONFIGURAÇÃO, e configuração some
 * sem deixar rastro em código.
 *
 * ---- O DEFEITO QUE ELA FECHA ----
 *
 * Em 03/09/2026 `monthly-report.component.spec` caiu uma vez e passou nas três
 * execuções seguintes, sem nenhuma mudança. Investigado em 04/09 com 50
 * execuções completas da suíte: **não reproduziu**. O que reproduziu foi a
 * CAUSA, por sonda:
 *
 *   - o teto padrão do vitest é 5000ms (sonda: "Test timed out in 5000ms");
 *   - o teste que caiu é o PRIMEIRO `it` de um arquivo pesado, então ele paga
 *     a compilação do componente — medido, 1997ms com a máquina ociosa;
 *   - na execução que falhou ele mediu **6132ms**, três vezes mais;
 *   - ele é SÍNCRONO, então o vitest não pode abortá-lo no meio: ele mede o
 *     tempo real e reprova depois. É por isso que o número aparece acima de
 *     5000 em vez de fixado nele.
 *
 * Ou seja: não era lógica, nem relógio, nem estado entre specs. Era um
 * ORÇAMENTO DE RELÓGIO DE PAREDE aplicado a um teste cujo custo é dominado por
 * compilação — e tempo de máquina não é a propriedade que aquele teste afirma.
 *
 * ⚠️ **`--isolate` é `false` por padrão no runner do Angular**, então os
 * arquivos dividem worker e a distribuição muda a cada rodada. É isso que
 * torna o cruzamento do teto intermitente em vez de constante.
 */
describe('o teto de tempo da suíte', () => {
  async function lerDoRepo(caminho: string): Promise<string> {
    const especificador = 'node:fs';
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fs: any = await import(/* @vite-ignore */ especificador);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let dir = (globalThis as any).process.cwd() as string;
    for (let i = 0; i < 10; i++) {
      if (fs.existsSync(`${dir}/angular.json`)) break;
      const pai = dir.slice(0, dir.lastIndexOf('/'));
      if (!pai || pai === dir) break;
      dir = pai;
    }
    return fs.readFileSync(`${dir}/${caminho}`, 'utf8');
  }

  /** O teto declarado no arquivo de runner, em ms. `null` se não houver. */
  function tetoDeclarado(fonte: string): number | null {
    const m = /testTimeout:\s*([\d_]+)/.exec(fonte);
    return m ? Number(m[1].replace(/_/g, '')) : null;
  }

  it('o `angular.json` continua apontando para o arquivo de runner', async () => {
    const angular = JSON.parse(await lerDoRepo('angular.json'));
    const options = angular.projects['aloca-web'].architect.test.options;

    expect(options.runnerConfig).toBe('vitest-base.config.ts');
    // O relógio e o teto são configurações irmãs: as duas somem calado.
    expect(options.setupFiles).toContain('src/test-setup.ts');
  });

  it('o teto está acima do padrão de 5s, que é onde a compilação encosta', async () => {
    const teto = tetoDeclarado(await lerDoRepo('vitest-base.config.ts'));

    expect(teto).not.toBeNull();
    // 5000 é o padrão; o primeiro teste de um arquivo pesado mediu 6132ms sob
    // carga. A folga precisa ser de outra ordem, não de mais alguns
    // milissegundos.
    expect(teto).toBeGreaterThanOrEqual(15_000);
  });

  it('a própria leitura reprova um arquivo sem teto — senão ela não prova nada', () => {
    expect(tetoDeclarado('export default defineConfig({ test: {} });')).toBeNull();
    expect(tetoDeclarado('testTimeout: 20_000')).toBe(20000);
    expect(tetoDeclarado('testTimeout: 5000')).toBe(5000);
  });
});
