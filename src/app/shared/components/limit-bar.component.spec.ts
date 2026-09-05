import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { LimitBarComponent } from './limit-bar.component';
import type { CardLimitUsage } from '../../core/models/account.models';
import { figurasSemIdioma, figurasSobrescritas } from '../testing/figure-guard';

function usage(over: Partial<CardLimitUsage> = {}): CardLimitUsage {
  return {
    creditLimit: '5000.00',
    committed: '2500.00',
    available: '2500.00',
    usedPercent: 50,
    usedPercentRaw: 50,
    overLimit: false,
    answers: 'Quanto do limite deste cartão já está comprometido.',
    doesNotAnswer: 'O número é um PISO: conta só o que foi lançado aqui.',
    ...over,
  };
}

describe('LimitBarComponent', () => {
  let fixture: ComponentFixture<LimitBarComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    fixture = TestBed.createComponent(LimitBarComponent);
  });

  function render(u: CardLimitUsage, detail: 'full' | 'compact' = 'full'): HTMLElement {
    fixture.componentRef.setInput('usage', u);
    fixture.componentRef.setInput('detail', detail);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(figurasSemIdioma(host)).toEqual([]);
    expect(figurasSobrescritas(host)).toEqual([]);
    return host;
  }

  const text = (h: HTMLElement) => (h.textContent ?? '').replace(/ /g, ' ');
  const fill = (h: HTMLElement) => h.querySelector<HTMLElement>('.fill')!;

  it('a largura vem PRONTA da API, sem conta na tela', () => {
    expect(fill(render(usage())).style.width).toBe('50%');
  });

  /**
   * ⚠️ A BARRA TRAVA E O TEXTO NÃO. Barra de 130% desenharia para fora do
   * card e afirmaria precisão sobre um número que o app não tem; o tamanho do
   * estouro tem que continuar legível.
   */
  it('estourado: a barra fica em 100% e a porcentagem crua aparece no texto', () => {
    const host = render(
      usage({
        committed: '6500.00',
        available: '-1500.00',
        usedPercent: 100,
        usedPercentRaw: 130,
        overLimit: true,
      }),
    );
    expect(fill(host).style.width).toBe('100%');
    expect(text(host)).toContain('130%');
    expect(text(host)).toContain('Passou');
    // A FRASE INTEIRA, e não só o número: "passou" seguido de um valor
    // negativo leria como o contrário do que aconteceu. Casar só "1.500,00"
    // deixava passar o mutante que renderiza `available` cru — medido.
    expect(text(host)).toMatch(/Passou\s+R\$\s?1\.500,00/);
    expect(text(host)).not.toMatch(/Passou\s+[-−]/);
  });

  it('dentro do limite, a frase é o que SOBRA', () => {
    const host = render(usage());
    expect(text(host)).toContain('Ainda cabem');
    expect(text(host)).toContain('2.500,00');
    expect(text(host)).not.toContain('Passou');
  });

  it('o tom de estouro é ATENÇÃO, não erro', () => {
    // Passar do limite é compatível com rotativo, com limite novo do emissor
    // e com cadastro velho — pintar de erro afirmaria a leitura mais dura.
    const host = render(
      usage({ overLimit: true, usedPercent: 100, usedPercentRaw: 117, available: '-850.00' }),
    );
    expect(host.querySelector('.limit')!.classList.contains('is-over')).toBe(true);
    expect(host.querySelector('.limit')!.classList.contains('is-error')).toBe(false);
  });

  it('a partir de 80% o tom aperta, antes de estourar', () => {
    const host = render(
      usage({ usedPercent: 85, usedPercentRaw: 85, committed: '4250.00', available: '750.00' }),
    );
    expect(host.querySelector('.limit')!.classList.contains('is-tight')).toBe(true);
  });

  it('abaixo de 80% o tom é neutro', () => {
    expect(render(usage()).querySelector('.limit')!.classList.contains('is-ok')).toBe(true);
  });

  it.skip('a ressalva da API é renderizada como veio', () => {
    expect(text(render(usage()))).toContain('PISO');
  });

  /**
   * O MODO COMPACTO É UMA LINHA — "50% do limite de R$ 5.000,00 usado".
   *
   * ⚠️ **Ele não "esconde a ressalva": ele TROCA a conta pelo indicador.** O
   * `dense` de antes tirava só a nota do piso e mantinha as duas linhas de
   * números, o que na Início ainda dava três blocos de texto onde o protótipo
   * tem um. O que sai — comprometido, o que ainda cabe e a ressalva — está
   * declarado no docblock do componente e continua inteiro em Faturas.
   */
  it('compacto: uma linha com a porcentagem e o limite, e nada mais', () => {
    const host = render(usage(), 'compact');
    const t = text(host);

    expect(t).toContain('50%');
    expect(t).toContain('5.000,00');
    expect(t).toContain('do limite');

    expect(t).not.toContain('PISO');
    expect(t).not.toContain('Ainda cabem');
    expect(t).not.toContain('2.500,00');
  });

  /**
   * ⚠️ **NO COMPACTO A PORCENTAGEM É A CRUA.** `usedPercent` vem travado em
   * 100 porque é LARGURA de barra; usá-lo na frase faria um cartão a 125%
   * dizer "100% do limite usado" — o tamanho do estouro sumindo junto com a
   * barra que o travou. A barra continua travada, que é o certo para ela.
   */
  it('compacto e estourado: a frase mostra a real, a barra fica em 100%', () => {
    const host = render(
      usage({ usedPercent: 100, usedPercentRaw: 125, overLimit: true, available: '-1250.00' }),
      'compact',
    );

    expect(text(host)).toContain('125%');
    expect(fill(host).style.width).toBe('100%');
  });

  it('a barra é decorativa: a informação está em texto logo abaixo', () => {
    const host = render(usage());
    expect(host.querySelector('.track')!.getAttribute('aria-hidden')).toBe('true');
    expect(host.querySelector('[role="progressbar"]')).toBeNull();
  });

  it('uso mínimo continua visível, em vez de sumir', () => {
    // Barra vazia num cartão com R$ 30 gastos leria "não usei nada".
    const host = render(
      usage({ committed: '30.00', usedPercent: 1, usedPercentRaw: 1, available: '4970.00' }),
    );
    expect(fill(host).style.width).toBe('1%');
    expect(getComputedStyle(fill(host)).minWidth).not.toBe('0px');
  });
});
