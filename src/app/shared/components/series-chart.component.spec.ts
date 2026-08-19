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

  it('desenha a faixa entre duas séries quando pedida', () => {
    fixture.componentRef.setInput('points', [
      { x: 0, values: { p10: '100.00', p90: '300.00' } },
      { x: 1, values: { p10: '150.00', p90: '400.00' } },
    ]);
    fixture.componentRef.setInput('series', []);
    fixture.componentRef.setInput('ariaLabel', 'Funil');
    fixture.componentRef.setInput('band', { upperKey: 'p90', lowerKey: 'p10', color: '#1d4ed8' });
    fixture.detectChanges();

    const band = element.querySelector('path.band');
    expect(band).not.toBeNull();
    // Polígono fechado: sobe pelo p90 e volta pelo p10.
    expect(band!.getAttribute('d')).toMatch(/Z$/);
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
