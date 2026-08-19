import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { MonthPickerComponent } from './month-picker.component';
import { currentMonth } from '../format/month';

describe('MonthPickerComponent', () => {
  let fixture: ComponentFixture<MonthPickerComponent>;
  let chosen: string[];

  beforeEach(() => {
    fixture = TestBed.createComponent(MonthPickerComponent);
    fixture.componentRef.setInput('month', '2026-08');
    chosen = [];
    fixture.componentInstance.monthChange.subscribe((month) => chosen.push(month));
    fixture.detectChanges();
  });

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function click(selector: string): void {
    element().querySelector<HTMLElement>(selector)?.click();
    fixture.detectChanges();
  }

  function openPanel(): void {
    click('.ui-month-trigger');
  }

  function cells(): string[] {
    return [...element().querySelectorAll('.cell')].map((cell) => (cell.textContent ?? '').trim());
  }

  it('mostra o mês em português, que é o motivo de existir', () => {
    // O <input type="month"> nativo escreve "August 2026": ele usa o locale do
    // navegador, não o da página.
    expect(element().querySelector('.ui-month-trigger')?.textContent).toContain('Agosto de 2026');
  });

  it('lista os doze meses abreviados em português', () => {
    openPanel();

    expect(cells()).toEqual([
      'jan',
      'fev',
      'mar',
      'abr',
      'mai',
      'jun',
      'jul',
      'ago',
      'set',
      'out',
      'nov',
      'dez',
    ]);
  });

  it('as setas do cabeçalho andam um mês para cada lado', () => {
    click('[aria-label="Mês anterior"]');
    click('[aria-label="Próximo mês"]');

    expect(chosen).toEqual(['2026-07', '2026-09']);
  });

  it('escolher um mês emite e fecha o painel', () => {
    openPanel();
    click('[data-month="2026-03"]');

    expect(chosen).toEqual(['2026-03']);
    expect(element().querySelector('.panel')).toBeNull();
  });

  it('o ano do painel anda sem trocar o mês selecionado', () => {
    openPanel();
    element().querySelectorAll<HTMLElement>('.years button')[0].click();
    fixture.detectChanges();

    // Só a grade mudou de ano: nada foi escolhido ainda.
    expect(chosen).toEqual([]);
    expect(element().querySelector('[data-month="2025-08"]')).toBeTruthy();
  });

  it('as setas do teclado andam pela grade: ← um mês, ↓ três', () => {
    openPanel();
    const panel = element().querySelector('.panel') as HTMLElement;

    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    fixture.detectChanges();
    expect(element().querySelector('[data-month="2026-07"]')?.getAttribute('tabindex')).toBe('0');

    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();
    expect(element().querySelector('[data-month="2026-10"]')?.getAttribute('tabindex')).toBe('0');
  });

  it('PageDown troca o ano sem sair do mês em foco', () => {
    openPanel();
    const panel = element().querySelector('.panel') as HTMLElement;

    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }));
    fixture.detectChanges();

    expect(element().querySelector('[data-month="2027-08"]')?.getAttribute('tabindex')).toBe('0');
    expect(chosen).toEqual([]);
  });

  it('marca o mês corrente mesmo quando outro está selecionado', () => {
    openPanel();
    const today = element().querySelector(`[data-month="${currentMonth()}"]`);

    expect(today?.getAttribute('aria-current')).toBe('date');
  });

  it('o atalho "Este mês" volta para o mês corrente', () => {
    openPanel();
    click('.today');

    expect(chosen).toEqual([currentMonth()]);
  });
});
