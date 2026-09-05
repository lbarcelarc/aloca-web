import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CollapsibleNoteComponent } from './collapsible-note.component';

@Component({
  imports: [CollapsibleNoteComponent],
  template: `
    <app-collapsible-note key="teste" summary="O que este ganho não inclui">
      <p>Provento não é modelado como saída de caixa.</p>
    </app-collapsible-note>
  `,
})
class Hospedeiro {}

/**
 * ⚠️ O jsdom do runner não traz um `localStorage` completo (`clear` não
 * existe), então o teste instala um dublê em memória — mesmo contorno já
 * documentado em `theme.service.spec` e `auth.e2e.spec`. O componente já lida
 * com storage indisponível por conta própria; ver o try/catch dele e o teste
 * do padrão-aberto abaixo.
 */
function dubleDeStorage(): Storage {
  const dados = new Map<string, string>();
  return {
    get length() {
      return dados.size;
    },
    clear: () => dados.clear(),
    getItem: (chave: string) => dados.get(chave) ?? null,
    key: (indice: number) => [...dados.keys()][indice] ?? null,
    removeItem: (chave: string) => void dados.delete(chave),
    setItem: (chave: string, valor: string) => void dados.set(chave, valor),
  } as Storage;
}

/**
 * O CONTRATO DA NOTA RECOLHÍVEL, e ele é sobre AGÊNCIA.
 *
 * Ela existe para cortar o peso permanente da prosa sem esconder nada de quem
 * ainda não leu: nasce ABERTA, e só passa a abrir recolhida depois que a
 * pessoa a fechou. Recolhida, o resumo continua NOMEANDO o assunto — ela vira
 * uma linha, nunca ausência.
 */
describe('CollapsibleNoteComponent', () => {
  let originalStorage: PropertyDescriptor | undefined;

  beforeEach(() => {
    originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      value: dubleDeStorage(),
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
  });

  function render() {
    const fixture = TestBed.createComponent(Hospedeiro);
    fixture.detectChanges();
    return fixture;
  }

  const detalhes = (f: ReturnType<typeof render>) =>
    (f.nativeElement as HTMLElement).querySelector('details')!;

  /**
   * ⚠️ O JSDOM NÃO DISPARA O EVENTO `toggle` do `<details>` — clicar no
   * `<summary>` inverte o `open` e o evento nunca chega. Sem isto, a
   * persistência parecia quebrada aqui e funcionava no navegador (conferido:
   * fechar a nota grava `aloca.nota.<key>` e ela reabre recolhida).
   *
   * O helper reproduz a sequência do navegador — muda o `open`, depois avisa —
   * para o teste exercitar o HANDLER, que é o que este componente escreve.
   */
  function fechar(fixture: ReturnType<typeof render>): void {
    const alvo = detalhes(fixture);
    alvo.open = false;
    alvo.dispatchEvent(new Event('toggle'));
    fixture.detectChanges();
  }

  it('nasce ABERTA: nada é escondido de quem ainda não leu', () => {
    const fixture = render();

    expect(detalhes(fixture).open).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('saída de caixa');
  });

  it('fechada, o resumo continua nomeando o assunto', () => {
    const fixture = render();
    fechar(fixture);

    expect(detalhes(fixture).open).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelector('.assunto')?.textContent).toContain(
      'O que este ganho não inclui',
    );
  });

  it('a escolha sobrevive a uma nova renderização', () => {
    fechar(render());

    expect(render().nativeElement.querySelector('details').open).toBe(false);
  });

  /**
   * ⚠️ O PADRÃO NO ERRO É ABERTO. Em aba anônima ou com dados de site
   * bloqueados o acesso ao `localStorage` ESTOURA — errar mostrando custa uma
   * linha, errar escondendo custa a ressalva inteira.
   */
  it('sem localStorage, abre — o erro nunca esconde a ressalva', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('bloqueado');
      },
    });

    expect(render().nativeElement.querySelector('details').open).toBe(true);
  });

  /** A chave separa as notas: fechar uma não pode fechar as outras. */
  it('a preferência é POR NOTA, não global', () => {
    localStorage.setItem('aloca.nota.outra', 'fechada');

    expect(render().nativeElement.querySelector('details').open).toBe(true);
  });
});
