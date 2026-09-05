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

/**
 * O CASO DA PROJEÇÃO: uma superfície escrita pela TELA, colocada dentro de um
 * `<app-card>`. É o buraco que a guarda tinha — ela subia procurando ancestral
 * com hífen no nome e atribuía isto ao spec do cartão, que não o escreveu.
 */
@Component({
  selector: 'app-caso-projetado',
  standalone: true,
  imports: [CardComponent],
  template: `<app-card title="T"><div class="minha-caixa">projetado</div></app-card>`,
  styles: `
    .minha-caixa {
      padding: 16px;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--surface-card);
    }
  `,
})
class CasoProjetado {}

/** Pílula: contorno, acolchoamento e raio de PÍLULA. Rótulo, não superfície. */
@Component({
  selector: 'app-caso-pilula',
  standalone: true,
  template: `<span class="selo">a pagar</span>`,
  styles: `
    .selo {
      display: inline-block;
      padding: 0 8px;
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-pill);
    }
  `,
})
class CasoPilula {}

/** `<label>` que ENVOLVE um controle: afordância. E um solto, que não é. */
@Component({
  selector: 'app-caso-rotulo',
  standalone: true,
  template: `
    <label class="escolha"><input type="radio" /><span>com controle</span></label>
    <label class="solto">sem controle</label>
  `,
  styles: `
    .escolha,
    .solto {
      display: block;
      padding: 12px;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--surface-card);
    }
  `,
})
class CasoRotulo {}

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

  /**
   * ⚠️ O CONTROLE DA PROJEÇÃO, e ele tem DUAS metades que precisam andar
   * juntas: a guarda tem que ACUSAR o que a tela projetou e continuar
   * ISENTANDO o interior do próprio cartão. Só a primeira metade tornaria a
   * guarda barulhenta em toda tela; só a segunda a devolveria ao buraco.
   */
  it('ACUSA superfície projetada dentro de um <app-card> — quem a escreveu foi a tela', () => {
    const achados = superficiesForaDoCartao(render(CasoProjetado));

    expect(achados.length).toBe(1);
    expect(achados[0].caminho).toContain('div.minha-caixa');
  });

  it('…e o interior do PRÓPRIO cartão continua isento', () => {
    // `section.ui-card` e o cabeçalho dele são escritos por `card.component`.
    // Se aparecessem aqui, todo spec do app acusaria o cartão que usa.
    //
    // ⚠️ A asserção é sobre o ELEMENTO ACUSADO, que é o ÚLTIMO segmento do
    // caminho — `caminho()` monta até três ancestrais, então a string do
    // achado legítimo já contém "ui-card" como ancestral. Casar a string
    // inteira fazia este teste falhar sobre uma guarda correta.
    const acusados = superficiesForaDoCartao(render(CasoProjetado)).map(
      (a) => a.caminho.split(' > ').at(-1) ?? '',
    );

    expect(acusados).toEqual(['div.minha-caixa']);
  });

  it('não acusa PÍLULA: raio de pílula é geometria de rótulo, não de cartão', () => {
    expect(superficiesForaDoCartao(render(CasoPilula))).toEqual([]);
  });

  /**
   * As duas metades de novo: a isenção do `<label>` é sobre CONTER um
   * controle, não sobre ser um `<label>`. Sem a segunda asserção, bastaria
   * isentar a tag inteira e todo rótulo do app viraria ponto cego.
   */
  it('não acusa `<label>` que envolve um controle — é afordância, como o botão', () => {
    const acusados = superficiesForaDoCartao(render(CasoRotulo)).map(
      (a) => a.caminho.split(' > ').at(-1) ?? '',
    );

    expect(acusados).not.toContain('label.escolha');
  });

  it('…mas ACUSA `<label>` solto: sem controle dentro, é só uma caixa com texto', () => {
    const acusados = superficiesForaDoCartao(render(CasoRotulo)).map(
      (a) => a.caminho.split(' > ').at(-1) ?? '',
    );

    expect(acusados).toContain('label.solto');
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

    /**
     * ⚠️ A ASSERÇÃO É "NÃO É A DO INVASOR", e não "está vazia".
     *
     * A versão anterior exigia `''`, o que só valia enquanto o cartão não
     * declarasse acolchoamento próprio. Hoje ele declara — `.ui-card` tem
     * `padding: var(--space-5)` no `card.component.scss`, e isso é o cartão
     * fazendo o trabalho dele, não um pai alcançando o interior.
     *
     * O que este teste sempre quis provar continua provado, e agora de forma
     * mais forte: se o encapsulamento quebrasse, o valor computado seria
     * `99px` ou `88px` — os dois seletores que o pai escreveu — e a igualdade
     * abaixo cairia. `toBe('')` passava também no caso em que o cartão
     * perdesse o próprio acolchoamento, que é defeito e não garantia.
     */
    expect(getComputedStyle(dentro).padding).toBe('var(--space-5)');
  });
});
