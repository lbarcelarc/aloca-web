import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { currentMonth, monthLabel, shiftMonth } from '../format/month';
import { ButtonDirective } from '../directives/button.directive';
import { IconComponent } from './icon.component';

/** Um mês do painel, já com o rótulo curto que a grade mostra. */
interface MonthCell {
  value: string;
  label: string;
  position: number;
}

const SHORT = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' });

/**
 * Escolha de mês, em português e igual em todo navegador.
 *
 * Substitui o `<input type="month">` nativo, que no Chrome aparece como
 * "August 2026" (o campo usa o locale do navegador, não o da página), tem uma
 * cara diferente em cada navegador e vira roleta no iOS. Aqui a navegação é a
 * mesma que a tela já oferecia — mês anterior, mês seguinte — mais um painel
 * com o ano e os doze meses.
 *
 * Sem limite de intervalo de propósito: a API aceita mês futuro (competência
 * de parcela) e passado.
 *
 * Teclado, dentro do painel: setas ←/→ andam um mês, ↑/↓ andam três (é a
 * geometria da grade), PageUp/PageDown trocam o ano, Home/End vão a janeiro e
 * dezembro, Enter escolhe, Esc fecha. O foco fica preso enquanto aberto e
 * volta para o gatilho ao fechar.
 */
@Component({
  selector: 'app-month-picker',
  imports: [ButtonDirective, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './month-picker.component.html',
  styleUrl: './month-picker.component.scss',
  host: {
    '(document:keydown.escape)': 'close()',
    '(document:click)': 'clickOutside($event)',
  },
})
export class MonthPickerComponent {
  /** Mês selecionado, `YYYY-MM`. */
  readonly month = input.required<string>();
  readonly monthChange = output<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  protected readonly open = signal(false);
  /** Ano que o painel mostra — pode diferir do mês selecionado ao navegar. */
  protected readonly year = signal(0);
  /** Mês em foco dentro da grade, para o teclado andar sem trocar de tela. */
  protected readonly cursor = signal('');

  protected readonly label = computed(() => monthLabel(this.month()));
  protected readonly today = currentMonth();

  protected readonly cells = computed<MonthCell[]>(() =>
    Array.from({ length: 12 }, (_, index) => {
      const position = index + 1;
      const short = SHORT.format(new Date(Date.UTC(this.year(), index, 1))).replace('.', '');
      return {
        value: `${this.year()}-${String(position).padStart(2, '0')}`,
        label: short,
        position,
      };
    }),
  );

  constructor() {
    // Abrir o painel sempre parte do mês selecionado, não de onde parou antes.
    effect(() => {
      if (this.open()) return;
      this.year.set(Number(this.month().slice(0, 4)));
      this.cursor.set(this.month());
    });
  }

  protected toggle(): void {
    this.open.update((open) => !open);
    // `setTimeout`, e não microtask: o painel só existe no DOM depois que a
    // detecção de mudanças roda, e sem foco lá dentro as setas não chegam nele.
    if (this.open()) setTimeout(() => this.focusCursor());
  }

  protected close(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.trigger()?.focus();
  }

  protected step(delta: number): void {
    this.monthChange.emit(shiftMonth(this.month(), delta));
  }

  protected stepYear(delta: number): void {
    this.year.update((year) => year + delta);
    this.cursor.update((cursor) => shiftMonth(cursor, delta * 12));
    setTimeout(() => this.focusCursor());
  }

  protected choose(value: string): void {
    this.monthChange.emit(value);
    this.close();
  }

  /** Atalho para o mês corrente, que é para onde se volta o tempo todo. */
  protected chooseToday(): void {
    this.choose(this.today);
  }

  /** Movimento dentro da grade: muda o foco, não a seleção. */
  protected navigate(event: KeyboardEvent): void {
    const moves: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -3,
      ArrowDown: 3,
      PageUp: -12,
      PageDown: 12,
    };
    const delta = moves[event.key];
    const cursor = this.cursor();

    if (delta !== undefined) {
      event.preventDefault();
      this.moveTo(shiftMonth(cursor, delta));
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      this.moveTo(`${cursor.slice(0, 4)}-${event.key === 'Home' ? '01' : '12'}`);
    }
  }

  private moveTo(value: string): void {
    this.cursor.set(value);
    this.year.set(Number(value.slice(0, 4)));
    setTimeout(() => this.focusCursor());
  }

  /** Fecha ao clicar fora — o painel não é modal, é um popover. */
  protected clickOutside(event: Event): void {
    if (!this.open()) return;
    if (!this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  /** Ciclo do Tab dentro do painel aberto. */
  protected trap(event: Event): void {
    const key = event as KeyboardEvent;
    const items = this.focusable();
    if (items.length === 0) return;

    const first = items[0];
    const last = items[items.length - 1];
    if (key.shiftKey && document.activeElement === first) {
      key.preventDefault();
      last.focus();
    } else if (!key.shiftKey && document.activeElement === last) {
      key.preventDefault();
      first.focus();
    }
  }

  private focusable(): HTMLElement[] {
    const panel = this.panel()?.nativeElement;
    return panel ? [...panel.querySelectorAll<HTMLElement>('button:not([disabled])')] : [];
  }

  private focusCursor(): void {
    const panel = this.panel()?.nativeElement;
    panel?.querySelector<HTMLElement>(`[data-month="${this.cursor()}"]`)?.focus();
  }

  private trigger(): HTMLElement | null {
    return this.host.nativeElement.querySelector('.ui-month-trigger');
  }
}
