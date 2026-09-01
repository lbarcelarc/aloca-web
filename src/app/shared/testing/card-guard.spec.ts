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

/**
 * Caixa de recado tem caixa própria e NÃO é cartão de tela — mas quem a isenta
 * é o `role`, que é ESTRUTURAL, e não o prefixo do nome.
 *
 * Este caso já existiu sem `role`, e passava pela isenção `ui-*`, que foi
 * removida. Ele passava pela razão errada: se alguém tirasse o `ui-` da classe
 * sem mexer em mais nada, o mesmo elemento — mesmo papel, mesma aparência —
 * passaria a ser acusado. Com `role`, a isenção acompanha o que o elemento É.
 */
@Component({
  selector: 'app-caso-vocabulario',
  standalone: true,
  template: `<p class="ui-alert warning" role="status">atenção</p>`,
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

/** Mesma caixa do caso acima, com o `ui-` e SEM o `role`. */
@Component({
  selector: 'app-caso-nome-sem-papel',
  standalone: true,
  template: `<p class="ui-parece-vocabulario">só o nome</p>`,
  styles: `
    .ui-parece-vocabulario {
      padding: 12px 16px;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--surface-card);
    }
  `,
})
class CasoNomeSemPapel {}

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

  it('não acusa caixa de recado — e a isenção é o `role`, não o nome da classe', () => {
    expect(superficiesForaDoCartao(render(CasoVocabulario))).toEqual([]);
  });

  /**
   * O CONTROLE QUE PROVA QUE A QUARTA ISENÇÃO MORREU.
   *
   * `ui-*` isentava por NOME. Sem `role`, o mesmo elemento tem que ser
   * acusado — senão a isenção nominal continua viva em algum lugar e
   * `.ui-empty` volta a se esconder.
   */
  it('CLASSE `ui-` SOZINHA NÃO ISENTA MAIS: sem `role`, a caixa é acusada', () => {
    const achados = superficiesForaDoCartao(render(CasoNomeSemPapel));
    expect(achados.length).toBe(1);
    expect(achados[0].caminho).toContain('p.ui-parece-vocabulario');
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
