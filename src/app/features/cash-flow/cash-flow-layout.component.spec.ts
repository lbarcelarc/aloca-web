import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { CashFlowLayoutComponent } from './cash-flow-layout.component';

/**
 * O mês é estado da FEATURE, não da tela: Lançamentos, Recorrentes e
 * Orçamento são visões do mesmo período, e trocar de aba não pode perdê-lo.
 *
 * ⚠️ **Recorrentes não é mensal e mesmo assim carrega o mês** — pela mesma
 * razão de Faturas: quem vem de julho tem que voltar para julho. Aba que
 * nasce sem `queryParams` apaga o `?month` da URL, e a volta cai em outro
 * período sem nada dito.
 *
 * Faturas não usa o mês, e é justamente por isso que ela o perdia: o link
 * nasceu sem `queryParams` e apagava o `?month` da URL. Quem revisava julho
 * clicava em Faturas para conferir uma compra e voltava para agosto — mesma
 * tela, outros números, nada dito.
 */
describe('CashFlowLayoutComponent', () => {
  let fixture: ComponentFixture<CashFlowLayoutComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(CashFlowLayoutComponent);
    fixture.detectChanges();
  });

  function abas(): { texto: string; href: string }[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('nav.subnav a')).map(
      (a) => ({
        texto: (a.textContent ?? '').trim(),
        href: a.getAttribute('href') ?? '',
      }),
    );
  }

  it('TODAS as abas carregam o mês na URL', () => {
    const lista = abas();
    // Contagem afirmada de propósito: aba nova que nasça sem o mês precisa
    // derrubar este arquivo, e não passar despercebida entre as outras.
    expect(lista.length).toBe(3);
    // Pelo negativo: nenhuma aba pode sair sem o mês. Basta uma para o
    // recorte se perder na primeira ida e volta.
    for (const aba of lista) {
      expect(aba.href, `${aba.texto} saiu sem o mês`).toContain('month=');
    }
  });

  it('as três abas dividem o mesmo mês, na ordem do produto', () => {
    const nomes = abas().map((a) => a.texto);
    expect(nomes).toEqual(['Lançamentos', 'Recorrentes', 'Orçamento']);
  });
});
