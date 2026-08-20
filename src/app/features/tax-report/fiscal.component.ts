import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';
import { MonthPickerComponent } from '../../shared/components/month-picker.component';
import { ButtonDirective } from '../../shared/directives/button.directive';
import { safeMonth } from '../../shared/format/month';
import { AnnualReportComponent } from './annual/annual-report.component';
import { MonthlyReportComponent } from './monthly/monthly-report.component';
import { TaxService } from './services/tax.service';

/**
 * Fiscal, em uma tela.
 *
 * Eram três lugares — mensal, anual e o CSV pendurado no anual —, e a pergunta
 * é sempre a mesma: quanto eu devo, e de quando. O que muda é o recorte, então
 * o recorte é um alternador ao lado do seletor, não um destino.
 *
 * COMO O MODO VIVE NA URL: a PRESENÇA de `year` é o modo anual. `month` fica
 * na URL nos dois modos, então alternar mês → ano → mês devolve o mesmo mês, e
 * não janeiro. Um link só com `?month=` (o do bloco de atenção, o da tabela do
 * anual) chega no modo mês por construção, sem precisar dizer o modo.
 *
 * O aviso de que isto é apoio, e não declaração, fica acima de qualquer número
 * — rodapé é justamente onde ninguém lê, e este é o mal-entendido mais caro
 * que a feature pode causar.
 */
@Component({
  selector: 'app-fiscal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ColdStartNoticeComponent,
    MonthPickerComponent,
    ButtonDirective,
    MonthlyReportComponent,
    AnnualReportComponent,
  ],
  templateUrl: './fiscal.component.html',
  styleUrl: './fiscal.component.scss',
})
export class FiscalComponent {
  private readonly service = inject(TaxService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly params = toSignal(this.route.queryParamMap);

  protected readonly annual = computed(() => this.params()?.has('year') ?? false);
  protected readonly month = computed(() => safeMonth(this.params()?.get('month')));

  /**
   * No modo mês o ano é o do mês selecionado. É ele que o botão de exportar
   * usa, e é por isso que o botão diz o ano em vez de "Exportar CSV": a API só
   * gera CSV ANUAL, e um rótulo genérico prometeria o arquivo do mês.
   */
  protected readonly year = computed(() =>
    this.annual() ? safeYear(this.params()?.get('year')) : Number(this.month().slice(0, 4)),
  );

  protected readonly downloading = signal(false);
  protected readonly downloadError = signal('');

  protected showMonth(): void {
    this.go({ year: null });
  }

  protected showYear(): void {
    this.go({ year: this.year() });
  }

  protected pickMonth(month: string): void {
    this.go({ month });
  }

  protected stepYear(delta: number): void {
    this.go({ year: this.year() + delta });
  }

  private go(queryParams: Record<string, string | number | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
    });
  }

  protected exportCsv(): void {
    if (this.downloading()) return;
    this.downloading.set(true);
    this.downloadError.set('');
    this.service.annualCsv(this.year()).subscribe({
      next: ({ blob, filename }) => {
        this.downloading.set(false);
        saveBlob(blob, filename);
      },
      error: () => {
        this.downloading.set(false);
        this.downloadError.set('Não foi possível gerar o CSV.');
      },
    });
  }
}

/** Ano válido da URL, ou o corrente. */
function safeYear(value: string | null | undefined): number {
  const year = Number(value);
  if (Number.isInteger(year) && year >= 2000 && year <= 2999) return year;
  return new Date().getFullYear();
}

/** Entrega o arquivo ao navegador a partir do blob autenticado. */
function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
