import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { SignedValueComponent } from './signed-value.component';

describe('SignedValueComponent', () => {
  let fixture: ComponentFixture<SignedValueComponent>;

  beforeEach(() => {
    fixture = TestBed.createComponent(SignedValueComponent);
  });

  function render(value: string, inputs: Record<string, unknown> = {}): HTMLElement {
    fixture.componentRef.setInput('value', value);
    for (const [key, input] of Object.entries(inputs)) {
      fixture.componentRef.setInput(key, input);
    }
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function text(element: HTMLElement): string {
    return (element.textContent ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
  }

  it('carrega o significado no sinal e na palavra, não só na cor', () => {
    // Precisa funcionar em daltonismo e impresso em preto e branco.
    expect(text(render('7000.00'))).toBe('+ R$ 7.000,00 lucro');
    expect(text(render('-20000.00'))).toBe('− R$ 20.000,00 prejuízo');
  });

  it('aceita as palavras do contexto de quem chama', () => {
    const element = render('-500.00', { negativeLabel: 'saída', positiveLabel: 'entrada' });

    expect(text(element)).toContain('saída');
  });

  it('valor zero não recebe sinal nem palavra', () => {
    const element = render('0.00');

    expect(text(element)).toBe('R$ 0,00');
    expect(element.querySelector('.ui-signed-sign')).toBeNull();
  });

  it('a cor é só reforço: a classe muda, o texto já dizia tudo', () => {
    const element = render('-1.00');

    expect(element.querySelector('.ui-signed')?.className).toContain('is-negative');
    expect(text(element)).toContain('−');
  });

  it('aceita a natureza vinda de fora, quando o valor não traz sinal', () => {
    // Fluxo de caixa: a API devolve "100.00" para receita e para despesa, e
    // quem classifica é o `type` do lançamento.
    const expense = render('100.00', {
      sign: 'negative',
      negativeLabel: 'despesa',
      positiveLabel: 'receita',
    });
    expect(text(expense)).toBe('− R$ 100,00 despesa');

    const income = render('100.00', {
      sign: 'positive',
      negativeLabel: 'despesa',
      positiveLabel: 'receita',
    });
    expect(text(income)).toBe('+ R$ 100,00 receita');
  });

  it('o sinal vem do texto da API, sem converter para número', () => {
    // "-0.01" tem o sinal no primeiro caractere; nada de parseFloat.
    expect(text(render('-0.01'))).toContain('− R$ 0,01');
  });
});
