import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { ChartPoint, ChartSeries, SeriesChartComponent } from './series-chart.component';

const SERIES: ChartSeries[] = [{ key: 'total', label: 'Patrimônio', color: '#1d4ed8' }];

describe('SeriesChartComponent', () => {
  let fixture: ComponentFixture<SeriesChartComponent>;
  let element: HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(SeriesChartComponent);
    element = fixture.nativeElement as HTMLElement;
  });

  function render(points: ChartPoint[], extra: Record<string, unknown> = {}): void {
    fixture.componentRef.setInput('points', points);
    fixture.componentRef.setInput('series', SERIES);
    fixture.componentRef.setInput('ariaLabel', 'Evolução do patrimônio');
    for (const [key, value] of Object.entries(extra)) {
      fixture.componentRef.setInput(key, value);
    }
    fixture.detectChanges();
  }

  it('rotula o topo com o maior valor REAL da série, vindo da string', () => {
    // Nada de tick calculado: o rótulo é o valor que a API mandou.
    render([
      { x: 1, values: { total: '10000.00' } },
      { x: 12, values: { total: '111651.39' } },
    ]);

    expect((element.textContent ?? '').replace(/ /g, ' ')).toContain('R$ 111.651,39');
  });

  it('desenha uma linha por série declarada', () => {
    render([
      { x: 1, values: { total: '100.00' } },
      { x: 2, values: { total: '200.00' } },
    ]);

    const paths = element.querySelectorAll('path.line');
    expect(paths).toHaveLength(1);
    expect(paths[0].getAttribute('d')).toMatch(/^M[\d.]+,[\d.]+ L[\d.]+,[\d.]+$/);
  });

  it('mantém a proporção: valor maior fica mais alto no desenho', () => {
    render([
      { x: 1, values: { total: '100.00' } },
      { x: 2, values: { total: '1000.00' } },
    ]);

    const coords = element
      .querySelector('path.line')!
      .getAttribute('d')!
      .replace('M', '')
      .split(' L')
      .map((pair) => Number(pair.split(',')[1]));

    // Em SVG o eixo Y cresce para baixo: o valor maior tem y menor.
    expect(coords[1]).toBeLessThan(coords[0]);
  });

  it('não quebra com série vazia', () => {
    render([]);

    expect(element.querySelector('svg')).not.toBeNull();
    expect(element.querySelector('path.line')?.getAttribute('d')).toBe('');
  });

  it('descreve o gráfico para leitor de tela', () => {
    render([{ x: 1, values: { total: '100.00' } }]);

    expect(element.querySelector('svg')?.getAttribute('aria-label')).toBe('Evolução do patrimônio');
    expect(element.querySelector('title')?.textContent).toBe('Evolução do patrimônio');
  });
});

/**
 * A LEITURA POR PONTO — o que substituiu o eixo Y rotulado.
 *
 * ⚠️ A recusa que estes testes protegem: rotular as linhas de grade exigiria
 * INVENTAR valores intermediários, e um tick em "R$ 21.030,25" é dinheiro que
 * o front calculou apresentado com a mesma cara dos que vieram da API. Todo
 * número exibido aqui é a string original de `point.values`.
 */
describe('SeriesChartComponent · leitura por ponto', () => {
  const DUAS: ChartSeries[] = [
    { key: 'a', label: 'Ações', color: 'var(--class-acao)' },
    { key: 'rf', label: 'Renda fixa', color: 'var(--class-renda-fixa)' },
  ];
  const POINTS: ChartPoint[] = [
    { x: 0, label: 'Jan 26', values: { a: '0.00', rf: '20000.00' } },
    { x: 1, label: 'Fev 26', values: { a: '11808.00', rf: '20184.00' } },
    { x: 2, label: 'Mar 26', values: { a: '30796.80', rf: '20369.69' } },
  ];

  function montar(points = POINTS) {
    const fixture = TestBed.createComponent(SeriesChartComponent);
    fixture.componentRef.setInput('points', points);
    fixture.componentRef.setInput('series', DUAS);
    fixture.componentRef.setInput('ariaLabel', 'Patrimônio por classe');
    fixture.detectChanges();
    return fixture;
  }

  const legenda = (host: HTMLElement) =>
    [...host.querySelectorAll('.legend li')].map((li) => (li.textContent ?? '').trim());

  it('a legenda lê o ÚLTIMO ponto por padrão — a pergunta usual é sobre agora', () => {
    const host = montar().nativeElement as HTMLElement;
    const itens = legenda(host);

    expect(itens[0]).toBe('Mar 26');
    expect(itens.join(' ')).toContain('30.796,80');
    expect(itens.join(' ')).toContain('20.369,69');
  });

  it('as setas andam ponto a ponto, e a legenda acompanha', () => {
    const fixture = montar();
    const host = fixture.nativeElement as HTMLElement;
    const svg = host.querySelector('svg')!;

    svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    fixture.detectChanges();
    expect(legenda(host)[0]).toBe('Jan 26');
    expect(legenda(host).join(' ')).toContain('20.000,00');

    svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(legenda(host)[0]).toBe('Fev 26');
    expect(legenda(host).join(' ')).toContain('20.184,00');
  });

  /**
   * ⚠️ TESTE PELO NEGATIVO da recusa do eixo Y. Se alguém rotular as linhas de
   * grade, aparecerá um valor que NÃO está em `point.values` — este teste
   * exige que todo texto monetário do componente venha dos pontos.
   */
  it('TESTE PELO NEGATIVO: nenhum valor exibido foi inventado pelo componente', () => {
    const host = montar().nativeElement as HTMLElement;
    const exibidos = ((host.textContent ?? '').match(/\d{1,3}(?:\.\d{3})*,\d{2}/g) ?? []).map((v) =>
      v.replace(/\./g, '').replace(',', '.'),
    );
    const doDado = new Set(POINTS.flatMap((p) => Object.values(p.values)));

    expect(exibidos.length).toBeGreaterThan(0);
    for (const valor of exibidos) expect(doDado).toContain(valor);
  });

  /**
   * O eixo X é HTML, e não `<text>` do SVG: com `preserveAspectRatio="none"`
   * o glifo estica junto com o desenho. Medido na tela antes da troca.
   */
  it('o eixo X sai FORA do svg, com o rótulo que o chamador nomeou', () => {
    const host = montar().nativeElement as HTMLElement;

    expect(host.querySelector('svg text')).toBeNull();
    expect(
      [...host.querySelectorAll('.x-axis .tick')].map((t) => (t.textContent ?? '').trim()),
    ).toEqual(['Jan 26', 'Fev 26', 'Mar 26']);
  });

  it('sem `label` nos pontos, não há eixo X — inventar "1, 2, 3" não diria de quê', () => {
    const semRotulo = POINTS.map(({ x, values }) => ({ x, values }));
    const host = montar(semRotulo).nativeElement as HTMLElement;

    expect(host.querySelector('.x-axis')).toBeNull();
  });
});
