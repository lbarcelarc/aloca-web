/**
 * A GUARDA TESTADA CONTRA O CASO QUE ELA DEVE PEGAR — regra da casa, e já
 * falhou sete vezes nesta sequência. `expect(infratores).toEqual([])` sozinho
 * não separa "não há ocorrência" de "não procurei ali".
 *
 * Os dois casos que ela DEVE pegar são reconstruções do que o protótipo faz:
 * o ícone anunciado, e o botão só-de-ícone nomeado por `title`.
 */
import { Component } from '@angular/core';
import { type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { IconComponent } from '../components/icon.component';
import { IconTileComponent } from '../components/icon-tile.component';
import { assertIconesDecorativos, controlesMudos, iconesAnunciados } from './icon-guard';
import { lerScss } from './scss-sources';

/**
 * Tokens que o ladrilho não pode pedir: os de MARCA (ele não é cromo de
 * produto) e os SEMÂNTICOS (ele não carrega dado, e vesti-lo de sinal faz o
 * sinal de verdade perder força — ver o docblock do componente).
 */
const PROIBIDOS = [
  '--brand-apex',
  '--brand-mid',
  '--brand-base',
  '--negative',
  '--warning',
  '--positive',
];

function proibidos(css: string): string[] {
  return PROIBIDOS.filter((token) => css.includes(`var(${token})`));
}

/** O que o protótipo faz: quatro botões só de ícone, nomeados por `title`. */
@Component({
  selector: 'app-caso-title',
  standalone: true,
  imports: [IconComponent],
  template: `<button type="button" title="Ver lançamentos">
    <app-icon name="caret-right" />
  </button>`,
})
class CasoTitle {}

/** O jeito certo, versão `aria-label`. */
@Component({
  selector: 'app-caso-rotulado',
  standalone: true,
  imports: [IconComponent],
  template: `<button type="button" aria-label="Ver lançamentos">
    <app-icon name="caret-right" />
  </button>`,
})
class CasoRotulado {}

/** O jeito certo, versão texto só para leitor de tela. */
@Component({
  selector: 'app-caso-oculto',
  standalone: true,
  imports: [IconComponent],
  template: `<button type="button">
    <app-icon name="plus" /><span class="visually-hidden">Novo lançamento</span>
  </button>`,
})
class CasoOculto {}

/** Ícone ao lado de texto: o caso comum, e o texto já nomeia. */
@Component({
  selector: 'app-caso-com-texto',
  standalone: true,
  imports: [IconComponent, IconTileComponent],
  template: `
    <app-icon-tile name="credit-card" />
    <h2>Fatura aberta</h2>
    <button type="button"><app-icon name="plus" /> Novo</button>
  `,
})
class CasoComTexto {}

function render<T>(tipo: Type<T>): HTMLElement {
  const fixture = TestBed.createComponent(tipo);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('icon-guard', () => {
  describe('o caso que a guarda DEVE pegar', () => {
    it('reprova o botão só de ícone nomeado por title — que é o que o protótipo faz', () => {
      const raiz = render(CasoTitle);
      expect(controlesMudos(raiz)).toHaveLength(1);
      expect(() => {
        assertIconesDecorativos(raiz);
      }).toThrow(/sem nome acessível/);
    });

    /**
     * ⚠️ Este é o autoteste do autoteste. `title` conta como nome acessível na
     * especificação, como último recurso — se a guarda o aceitasse, ela
     * passaria exatamente no caso acima. O `expect` abaixo fixa a decisão de
     * NÃO o aceitar, para que ninguém a "conserte" achando que é falso
     * positivo.
     */
    it('title não conta como nome, e é decisão — não descuido', () => {
      const raiz = render(CasoTitle);
      expect(raiz.querySelector('button')?.getAttribute('title')).toBe('Ver lançamentos');
      expect(controlesMudos(raiz)).toHaveLength(1);
    });
  });

  describe('o que ela precisa deixar passar', () => {
    it('aceita aria-label', () => {
      const raiz = render(CasoRotulado);
      expect(controlesMudos(raiz)).toEqual([]);
      expect(() => {
        assertIconesDecorativos(raiz);
      }).not.toThrow();
    });

    it('aceita texto só para leitor de tela', () => {
      const raiz = render(CasoOculto);
      expect(controlesMudos(raiz)).toEqual([]);
    });

    it('não cobra nome de controle que já tem texto visível', () => {
      const raiz = render(CasoComTexto);
      expect(controlesMudos(raiz)).toEqual([]);
      expect(() => {
        assertIconesDecorativos(raiz);
      }).not.toThrow();
    });
  });

  describe('a primeira metade: ícone não chega à árvore de acessibilidade', () => {
    it('todo ícone renderizado sai com aria-hidden', () => {
      const raiz = render(CasoComTexto);
      const svgs = Array.from(raiz.querySelectorAll('app-icon svg'));
      expect(svgs.length).toBeGreaterThan(0);
      expect(iconesAnunciados(raiz)).toEqual([]);
    });

    /**
     * O controle da primeira varredura: sem um `svg` sem `aria-hidden` para
     * achar, `iconesAnunciados` devolveria `[]` tanto por não haver infração
     * quanto por não estar olhando.
     */
    it('e a varredura REPROVA quando o aria-hidden sai', () => {
      const raiz = render(CasoComTexto);
      raiz.querySelector('app-icon svg')?.removeAttribute('aria-hidden');
      expect(iconesAnunciados(raiz)).toHaveLength(1);
      expect(() => {
        assertIconesDecorativos(raiz);
      }).toThrow(/sem aria-hidden/);
    });
  });

  describe('o ícone e o ladrilho', () => {
    it('o ícone desenha um path e não anuncia nada', () => {
      const raiz = render(CasoComTexto);
      const svg = raiz.querySelector('app-icon svg');
      expect(svg?.getAttribute('aria-hidden')).toBe('true');
      expect(svg?.getAttribute('focusable')).toBe('false');
      expect(svg?.querySelector('path')?.getAttribute('d')?.length).toBeGreaterThan(50);
    });

    /**
     * ⚠️ ESTE TESTE JÁ PASSOU PELO MOTIVO ERRADO, e o registro fica.
     *
     * A primeira versão lia `getComputedStyle(tile).background` e afirmava que
     * ele não continha `--brand`. Medido: **o jsdom NÃO aplica `:host`** —
     * `background` volta `rgba(0, 0, 0, 0)` e `width`/`borderRadius` voltam
     * VAZIOS. A asserção passava por não estar olhando.
     *
     * (Isto não contradiz o que já estava registrado sobre o jsdom aplicar
     * estilo de componente: aquilo vale para seletor de CLASSE dentro da view.
     * `:host` é outro caso — o estilo do host vem da view do PAI.)
     *
     * A leitura é de FONTE, como nas duas guardas de `.scss`, e por isso os
     * estilos destes dois componentes moram em `.scss` e não inline: inline no
     * `.ts` eles ficariam invisíveis para `lerScss`, e portanto para
     * `figure-face` e `spacing-grid` também.
     */
    it('o ladrilho não pede cor de marca nem de sinal', async () => {
      const fontes = await lerScss();
      const css = fontes['app/shared/components/icon-tile.component.scss'];
      expect(css).toBeDefined();
      expect(proibidos(css)).toEqual([]);
    });

    /**
     * O controle da varredura acima: sem ele, `proibidos()` devolveria `[]`
     * tanto por não haver infração quanto por o predicado não casar com nada.
     * Este é o ladrilho do protótipo — âmbar de marca — e ele TEM que reprovar.
     */
    it('e a varredura REPROVA o ladrilho âmbar do protótipo', () => {
      const mutante = `:host { background: var(--brand-apex); color: var(--negative); }`;
      expect(proibidos(mutante)).toEqual(['--brand-apex', '--negative']);
    });
  });
});
