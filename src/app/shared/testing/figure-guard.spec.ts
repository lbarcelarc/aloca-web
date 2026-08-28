/**
 * A GUARDA TESTADA CONTRA CASOS QUE ELA DEVE PEGAR.
 *
 * É a regra da casa, e ela já falhou três vezes nesta sequência: `copy.spec`
 * só lia `.html`; `user-facing-text` só pegaria services; `figure-face`
 * começava em `src/app/`. Varredura que nunca reprovou não prova que o
 * código está limpo — prova que ninguém mediu o alcance dela.
 *
 * Os dois primeiros casos abaixo são RECONSTRUÇÕES dos defeitos reais, com
 * a marcação que estava na produção em 28/08/2026.
 */
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { figurasSemIdioma, figurasSobrescritas } from './figure-guard';

/** A fatura da Início, como estava: `<strong>` sem classe nenhuma. */
@Component({
  selector: 'app-caso-ausencia',
  standalone: true,
  template: `<p class="invoice"><strong>R$ 1.239,80</strong></p>`,
})
class CasoAusencia {}

/** O Fiscal, como estava: a regra do ladrilho vencendo o posto. */
@Component({
  selector: 'app-caso-sobrescrita',
  standalone: true,
  template: `<div class="tile"><strong class="ui-figure">R$ 0,00</strong></div>`,
  styles: `
    .tile strong {
      font-size: 28px;
    }
  `,
})
class CasoSobrescrita {}

/** O mesmo par, agora certo. */
@Component({
  selector: 'app-caso-limpo',
  standalone: true,
  template: `
    <p class="invoice"><strong class="ui-figure-inline">R$ 1.239,80</strong></p>
    <div class="tile"><strong class="ui-figure">R$ 0,00</strong></div>
    <table>
      <tbody>
        <tr>
          <td class="numeric">R$ 10,00</td>
        </tr>
      </tbody>
    </table>
    <span class="visually-hidden">R$ 99,00</span>
    <p>Soma de 1 conta ativa, com 12 parcelas.</p>
  `,
  styles: `
    .tile {
      font-size: 28px;
    }
  `,
})
class CasoLimpo {}

function render(tipo: unknown): HTMLElement {
  const f = TestBed.createComponent(tipo as never);
  f.detectChanges();
  return f.nativeElement as HTMLElement;
}

describe('guarda do posto', () => {
  it('PEGA a ausência de idioma — o defeito da fatura da Início', () => {
    const achados = figurasSemIdioma(render(CasoAusencia));
    expect(achados.length).toBe(1);
    expect(achados[0].texto).toContain('1.239,80');
    expect(achados[0].caminho).toContain('p.invoice > strong');
  });

  it('PEGA a sobrescrita do corpo — o defeito do Fiscal', () => {
    const achados = figurasSobrescritas(render(CasoSobrescrita));
    expect(achados.length).toBe(1);
    expect(achados[0].texto).toBe('font-size: 28px');
  });

  it('não acusa o que está certo, e não confunde herança com sobrescrita', () => {
    const raiz = render(CasoLimpo);
    expect(figurasSemIdioma(raiz)).toEqual([]);
    // O `.tile` declara 28px e o posto está DENTRO dele: sem propagação de
    // herança no jsdom, isto tem que continuar vazio — é o que garante que a
    // guarda não grita em toda tela que tem um contêiner com corpo próprio.
    expect(figurasSobrescritas(raiz)).toEqual([]);
  });

  it('conta dinheiro em PROSA como ausência — é a decisão desta rodada', () => {
    @Component({
      selector: 'app-prosa',
      standalone: true,
      template: `<p>somando R$ 1.200,00 no plano</p>`,
    })
    class Prosa {}
    expect(figurasSemIdioma(render(Prosa)).length).toBe(1);
  });

  it('NÃO cobra número que não é valor — o escopo é declarado', () => {
    @Component({
      selector: 'app-contagem',
      standalone: true,
      template: `<p>em 1 cartão, com 12 parcelas, em 05/08/2026</p>`,
    })
    class Contagem {}
    expect(figurasSemIdioma(render(Contagem))).toEqual([]);
  });
});
