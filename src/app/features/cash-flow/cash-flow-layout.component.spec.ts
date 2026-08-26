import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { CashFlowLayoutComponent } from './cash-flow-layout.component';

/**
 * O mês é estado da FEATURE, não da tela: Lançamentos, Faturas e Orçamento
 * são visões do mesmo período, e trocar de aba não pode perdê-lo.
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
    return [...(fixture.nativeElement as HTMLElement).querySelectorAll('nav.subnav a')].map(
      (a) => ({
        texto: (a.textContent ?? '').trim(),
        href: a.getAttribute('href') ?? '',
      }),
    );
  }

  it('as três abas carregam o mês na URL', () => {
    const lista = abas();
    expect(lista.length).toBe(3);
    // Pelo negativo: nenhuma aba pode sair sem o mês. Basta uma para o
    // recorte se perder na primeira ida e volta.
    for (const aba of lista) {
      expect(aba.href, `${aba.texto} saiu sem o mês`).toContain('month=');
    }
  });

  it('Faturas leva o mês junto, mesmo não usando ele', () => {
    const faturas = abas().find((a) => a.texto === 'Faturas')!;
    expect(faturas.href).toContain('/lancamentos/faturas');
    expect(faturas.href).toContain('month=');
  });
});
