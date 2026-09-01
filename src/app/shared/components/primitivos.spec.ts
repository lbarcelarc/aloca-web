import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { EmptyStateComponent } from './empty-state.component';
import { SkeletonComponent } from './skeleton.component';
import { ToastHostComponent } from './toast-host.component';
import { ColdStartNoticeComponent } from './cold-start-notice.component';
import { figurasSemIdioma, figurasSobrescritas } from '../testing/figure-guard';
import { superficiesForaDoCartao } from '../testing/card-guard';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

/**
 * OS QUATRO PRIMITIVOS COMPARTILHADOS, SOB GUARDA.
 *
 * ⚠️ **UMA INFRAÇÃO AQUI NÃO É UM CASO — É UMA POR TELA QUE USA O
 * COMPONENTE.** `app-empty-state` aparece em 10 telas e
 * `app-cold-start-notice` em 7; `app-toast-host` está na casca, logo em
 * todas. E nenhuma dessas telas acusaria o defeito no próprio spec: o
 * `card-guard` isenta, por construção, tudo o que está DENTRO de outro
 * componente, porque cada spec responde pelo próprio DOM.
 *
 * Ou seja: estes quatro só podem ser cobrados aqui. Enquanto este arquivo não
 * existiu, eles eram o ponto cego exato da guarda.
 */
function guardas(raiz: HTMLElement) {
  return {
    semIdioma: figurasSemIdioma(raiz),
    sobrescritas: figurasSobrescritas(raiz),
    foraDoCartao: superficiesForaDoCartao(raiz),
  };
}
const LIMPO = { semIdioma: [], sobrescritas: [], foraDoCartao: [] };

/**
 * ⚠️ O COMPONENTE É A RAIZ DO FIXTURE, e não pode ser embrulhado num
 * hospedeiro. Foi o primeiro erro desta rodada: com
 * `<app-empty-state>` dentro de um `@Component` de teste, tudo o que é
 * interior dele passa a estar "dentro de OUTRO componente" e cai na primeira
 * isenção da guarda — que existe para o spec de uma tela não acusar o cartão
 * do modal que ela apenas usa. O resultado foi verde sobre um componente que
 * infringe: a guarda testada do jeito errado mede o alcance, de novo.
 */
function montar<T>(tipo: new () => T, entradas: Record<string, unknown> = {}): ComponentFixture<T> {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(tipo);
  for (const [chave, valor] of Object.entries(entradas))
    fixture.componentRef.setInput(chave, valor);
  fixture.detectChanges();
  return fixture;
}

describe('primitivos compartilhados', () => {
  it('app-empty-state — usado em 10 telas', () => {
    const fixture = montar(EmptyStateComponent, {
      title: 'Nada aqui',
      description: 'Descrição do vazio.',
    });
    const raiz = fixture.nativeElement as HTMLElement;
    // Primeiro provar que renderizou: guarda sobre DOM vazio passa sempre.
    expect(raiz.textContent).toContain('Nada aqui');
    // A caixa é o cartão, com o tom `empty` — não mais uma `.ui-empty` própria.
    expect(raiz.querySelector('.ui-card.is-empty')).not.toBeNull();
    expect(guardas(raiz)).toEqual(LIMPO);
  });

  it('app-skeleton', () => {
    const fixture = montar(SkeletonComponent, { lines: 3 });
    const raiz = fixture.nativeElement as HTMLElement;
    expect(raiz.querySelectorAll('*').length).toBeGreaterThan(0);
    expect(guardas(raiz)).toEqual(LIMPO);
  });

  it('app-toast-host — vive na casca, logo em toda tela', () => {
    // O host nasce vazio (sem toast na fila), então o que a guarda cobre aqui
    // é o `:host` e a casca — o corpo do toast só existe com fila cheia, e
    // isso fica declarado como não coberto.
    const fixture = montar(ToastHostComponent);
    expect(guardas(fixture.nativeElement as HTMLElement)).toEqual(LIMPO);
  });

  it('app-cold-start-notice — usado em 7 telas', () => {
    // Idem: a faixa só aparece durante uma chamada lenta. O que se cobre é o
    // componente montado; o estado visível fica declarado como não coberto.
    const fixture = montar(ColdStartNoticeComponent);
    expect(guardas(fixture.nativeElement as HTMLElement)).toEqual(LIMPO);
  });

  /**
   * O CONTROLE NEGATIVO, e ele é obrigatório aqui.
   *
   * Os quatro testes acima afirmam AUSÊNCIA de infração. Sozinhos, eles passam
   * igual se a guarda não estiver enxergando o interior destes componentes — e
   * este arquivo já errou exatamente assim uma vez, quando os primitivos eram
   * embrulhados num hospedeiro e caíam na isenção de "dentro de outro
   * componente".
   *
   * Então: um componente que constrói descaradamente a própria superfície,
   * renderizado do mesmo jeito que os quatro. Se a guarda não reprovar ESTE,
   * o verde dos outros não vale nada.
   */
  it('a própria guarda reprova uma superfície feita à mão — senão o verde acima não prova nada', () => {
    const fixture = montar(SuperficieFeitaAMao);
    const achados = superficiesForaDoCartao(fixture.nativeElement as HTMLElement);

    expect(achados.length).toBeGreaterThan(0);
    expect(achados[0].caminho).toContain('div.caixa');
  });
});

@Component({
  selector: 'app-superficie-feita-a-mao',
  template: `<div class="caixa">um cartão que não é o cartão</div>`,
  styles: `
    .caixa {
      padding: var(--space-4);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      background: var(--surface-card);
    }
  `,
})
class SuperficieFeitaAMao {}
