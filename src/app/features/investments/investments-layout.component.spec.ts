import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { InvestmentsLayoutComponent } from './investments-layout.component';

/**
 * A TELA DO PATRIMÔNIO PASSA A TER O PATRIMÔNIO.
 *
 * Medido na produção antes desta rodada, com uma posição real: o primeiro
 * número da tela aparecia a 313px do cabeçalho e era a QUANTIDADE de cotas;
 * o primeiro valor em reais, a 344px, era o preço médio. O TOTAL não existia
 * em lugar nenhum da página — quem o mostrava era a Início, que não é a tela
 * do patrimônio.
 *
 * A posição importa tanto quanto a presença: acima das abas. Dentro de uma
 * aba, o total diria respeito a metade do dinheiro — a mesma razão pela qual
 * a série e a projeção são blocos, e não abas.
 */
describe('InvestmentsLayoutComponent', () => {
  let raiz: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(InvestmentsLayoutComponent);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController);
    raiz = fixture.nativeElement as HTMLElement;
  });

  it('a tese está na tela', () => {
    expect(raiz.querySelector('app-patrimony-total')).not.toBeNull();
  });

  it('a tese vem ANTES das abas — o total é de tudo, não de uma aba', () => {
    const tese = raiz.querySelector('app-patrimony-total') as Element;
    const abas = raiz.querySelector('nav.subnav') as Element;

    expect(tese.compareDocumentPosition(abas) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
