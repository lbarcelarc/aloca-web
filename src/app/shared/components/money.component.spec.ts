import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { MoneyComponent } from './money.component';
import { formatMoney, formatMoneyParts } from '../format/decimal-format';

/**
 * A REGRA MAIS FIRME DO PROJETO: valor monetário é STRING, do começo ao fim.
 *
 * A partição em moeda e número é o ponto onde alguém seria tentado a
 * converter — e um `Number()` aqui não quebraria nada visível em valor
 * pequeno. Por isso o teste central usa um valor acima de 2^53, onde a
 * conversão MUDA os dígitos.
 */
describe('MoneyComponent', () => {
  let fixture: ComponentFixture<MoneyComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [MoneyComponent] });
    fixture = TestBed.createComponent(MoneyComponent);
  });

  function render(value: string | null): HTMLElement {
    fixture.componentRef.setInput('value', value);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const t = (el: Element | null) => (el?.textContent ?? '').replace(/ /g, ' ');

  it('separa moeda, parte inteira e centavos em elementos próprios', () => {
    const el = render('1234.56');

    expect(t(el.querySelector('.ui-money-cur'))).toBe('R$ ');
    expect(t(el.querySelector('.ui-money-val'))).toBe('1.234');
    expect(t(el.querySelector('.ui-money-cents'))).toBe(',56');
    expect(t(el.querySelector('.ui-money-sign'))).toBe('');
  });

  /**
   * ⚠️ A VÍRGULA VAI COM OS CENTAVOS, e este é o teste que decide.
   *
   * Ligar a chave no primeiro dígito da fração (e não no separador) deixaria a
   * vírgula na parte inteira: ela sairia no corpo cheio ao lado de centavos
   * rebaixados, e a única marca que separa reais de centavos ficaria do lado
   * errado. O defeito é sutil o bastante para passar no olho.
   */
  it('o separador decimal viaja com os centavos, não com a parte inteira', () => {
    const el = render('1234.56');

    expect(t(el.querySelector('.ui-money-val'))).not.toContain(',');
    expect(t(el.querySelector('.ui-money-cents'))).toMatch(/^,/);
  });

  /**
   * PELO NEGATIVO: rebaixar centavos é decisão do SLOT (o herói do saldo), e
   * o componente não pode nascer com ela. Se a cor entrar aqui, todo dinheiro
   * do app passa a ter centavos apagados — inclusive na coluna de tabela,
   * onde o que se compara linha a linha é justamente a vírgula alinhada.
   */
  it('o componente NÃO decide a cor dos centavos', () => {
    render('1234.56');

    const estilo = (fixture.nativeElement as HTMLElement).ownerDocument.querySelector('style');
    expect(estilo?.textContent ?? '').not.toContain('ui-money-cents');
  });

  /**
   * O invariante que protege a tela: partir o valor não pode MUDAR o valor.
   * O que se lê é exatamente o que o pipe `money` escreveria.
   */
  it('o texto na tela é idêntico ao do pipe money', () => {
    for (const v of ['1234.56', '0.00', '9.90', '1234567.89', '-15.00']) {
      const el = render(v);
      expect(t(el), v).toBe(formatMoney(v).replace(/ /g, ' '));
    }
  });

  /**
   * PELO NEGATIVO, e é o teste que existe para não deixar passar um
   * `Number()` futuro: 9007199254740993 é maior que 2^53, e a conversão para
   * `number` arredonda para ...994. Se este teste falhar com o último dígito
   * trocado, alguém converteu dinheiro em algum ponto do caminho.
   */
  it('valor acima de 2^53 atravessa com os dígitos intactos', () => {
    const el = render('9007199254740993.99');

    expect(t(el.querySelector('.ui-money-val'))).toBe('9.007.199.254.740.993');
    expect(t(el.querySelector('.ui-money-cents'))).toBe(',99');
    // Junto, o valor continua íntegro: a partição não pode PERDER dígito.
    expect(t(el)).toBe('R$ 9.007.199.254.740.993,99');
    expect(t(el)).not.toContain('994');
  });

  it('o sinal fica FORA da moeda, e antes dela, como a locale escreve', () => {
    const el = render('-15.00');

    expect(t(el.querySelector('.ui-money-sign'))).toBe('-');
    // Rebaixar o sinal junto com a moeda encolheria a única marca que separa
    // dever de ter.
    expect(t(el.querySelector('.ui-money-cur'))).not.toContain('-');
    expect(t(el)).toBe('-R$ 15,00');
  });

  it('sem valor, mostra o travessão e nenhuma moeda', () => {
    const el = render(null);

    expect(t(el.querySelector('.ui-money-val'))).toBe('—');
    expect(t(el.querySelector('.ui-money-cur'))).toBe('');
  });
});
describe('formatMoneyParts', () => {
  it('devolve as quatro partes, na ordem da locale', () => {
    expect(formatMoneyParts('1234.56')).toEqual({
      sign: '',
      currency: 'R$ ',
      number: '1.234',
      cents: ',56',
    });
  });

  it('preserva casas significativas, como o pipe', () => {
    expect(formatMoneyParts('34.99900000', 8)).toMatchObject({
      number: '34',
      cents: ',999',
    });
  });

  /**
   * O INVARIANTE DA PARTIÇÃO: as quatro partes concatenadas são exatamente o
   * que o pipe escreveria. É ele que impede um pedaço de sumir ou de aparecer
   * duas vezes quando alguém mexer no laço.
   */
  it('as quatro partes remontam o texto do pipe', () => {
    for (const v of ['1234.56', '0.00', '9.90', '-15.00', '9007199254740993.99']) {
      const p = formatMoneyParts(v);
      expect(p.sign + p.currency + p.number + p.cents, v).toBe(formatMoney(v));
    }
  });

  /** Pelo negativo: nada de `NaN`, `0` ou `undefined` no lugar do vazio. */
  it('vazio, nulo e indefinido dão travessão — nunca zero', () => {
    for (const v of [null, undefined, '']) {
      expect(formatMoneyParts(v)).toEqual({ sign: '', currency: '', number: '\u2014', cents: '' });
    }
  });
});
