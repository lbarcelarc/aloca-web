/**
 * A GUARDA TESTADA CONTRA O CASO QUE ELA DEVE PEGAR — regra da casa, e já
 * falhou quatro vezes nesta sequência.
 *
 * O primeiro caso é a RECONSTRUÇÃO do que existia antes desta rodada: o
 * `section.block` que seis componentes repetiam, com o acolchoamento que
 * cada um escolheu.
 */
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { CardComponent } from '../components/card.component';
import { superficiesForaDoCartao } from './card-guard';

/** O cartão feito à mão — o defeito que esta rodada removeu. */
@Component({
  selector: 'app-caso-cartao-proprio',
  standalone: true,
  template: `<section class="block"><h2>Este mês</h2></section>`,
  styles: `
    .block {
      padding: 1.1rem 1.4rem;
      border: 1px solid var(--border);
      border-radius: 12px;
      background: var(--surface-card);
    }
  `,
})
class CasoCartaoProprio {}

/** O jeito certo: o cartão é o componente, e o conteúdo não desenha caixa. */
@Component({
  selector: 'app-caso-certo',
  standalone: true,
  imports: [CardComponent],
  template: `<app-card title="Este mês"><p class="nota">conteúdo</p></app-card>`,
  styles: `
    .nota {
      margin: 0;
    }
  `,
})
class CasoCerto {}

/** Vocabulário compartilhado tem caixa própria e NÃO é cartão de tela. */
@Component({
  selector: 'app-caso-vocabulario',
  standalone: true,
  template: `<p class="ui-alert warning">atenção</p>`,
  styles: `
    .ui-alert {
      padding: 12px 16px;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--surface-card);
    }
  `,
})
class CasoVocabulario {}

function render(tipo: unknown): HTMLElement {
  const f = TestBed.createComponent(tipo as never);
  f.detectChanges();
  return f.nativeElement as HTMLElement;
}

describe('guarda da superfície', () => {
  it('PEGA o cartão construído à mão — o `section.block` de antes', () => {
    const achados = superficiesForaDoCartao(render(CasoCartaoProprio));
    expect(achados.length).toBe(1);
    expect(achados[0].caminho).toContain('section.block');
    expect(achados[0].padding).toContain('1.1rem');
  });

  it('não acusa quem usa <app-card>', () => {
    expect(superficiesForaDoCartao(render(CasoCerto))).toEqual([]);
  });

  it('não acusa o vocabulário compartilhado `ui-*`', () => {
    expect(superficiesForaDoCartao(render(CasoVocabulario))).toEqual([]);
  });

  it('o acolchoamento do cartão é inalcançável de fora — medido, não suposto', () => {
    @Component({
      selector: 'app-invasor',
      standalone: true,
      imports: [CardComponent],
      template: `<app-card title="X">c</app-card>`,
      styles: `
        .ui-card {
          padding: 99px;
        }
        app-card .ui-card {
          padding: 88px;
        }
      `,
    })
    class Invasor {}

    const raiz = render(Invasor);
    const dentro = raiz.querySelector('.ui-card') as HTMLElement;
    // Vazio: NENHUM dos dois seletores do pai alcança o interior do cartão.
    expect(getComputedStyle(dentro).padding).toBe('');
  });
});
