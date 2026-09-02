import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AnnualClassSummary,
  AnnualTaxReport,
  MonthlyTaxReport,
} from '../../../core/models/tax.models';
import { formatMoney } from '../../../shared/format/decimal-format';
import { monthLabel } from '../../../shared/format/month';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { TaxService } from '../services/tax.service';
import { hasValue } from '../utils/tax-notes';
import { CardComponent } from '../../../shared/components/card.component';
import { IconTileComponent } from '../../../shared/components/icon-tile.component';
import { DataTableDirective } from '../../../shared/directives/data-table.directive';
import { SignedValueComponent } from '../../../shared/components/signed-value.component';
import { TermComponent } from '../../../shared/components/term.component';

/** Uma linha do resumo anual por classe fiscal. */
interface ClassRow {
  label: string;
  summary: AnnualClassSummary;
}

/**
 * A SITUAÇÃO DE UM MÊS — e por que ela NÃO tem quatro estados.
 *
 * O protótipo desenha um selo por mês com quatro rótulos: isento, tributado,
 * prejuízo e sem apuração. Os quatro SÃO deriváveis sem o front decidir regra
 * fiscal nenhuma — `isExempt` é veredito da API, "prejuízo" é o sinal de
 * `grossResult`, "tributado" é `taxDue` acima de zero, e nada disso reimplementa
 * uma alíquota ou um limite.
 *
 * ⚠️ **O PROBLEMA NÃO É DERIVAR, É AGREGAR.** Aqueles três campos são POR
 * apuração — swing, day trade e cripto —, e um mês tem até três delas, que não
 * se compensam entre si. Um mês com swing isento, day trade no prejuízo e
 * cripto tributado tem os TRÊS rótulos ao mesmo tempo, e um selo só teria que
 * escolher um: aí sim o front estaria decidindo, e decidindo o que a apuração
 * mantém separado de propósito.
 *
 * Então o selo usa exclusivamente o que a API já agrega POR MÊS —
 * `totalTaxDueViaDarf` e `totalIrWithheldAtSource`, que são campos do
 * `MonthlyTaxReport`, não de uma apuração. São quatro estados, e nenhum deles
 * atravessa os eixos:
 *
 *   sem apuração     nenhum movimento em nenhum eixo
 *   a pagar          `totalTaxDueViaDarf` > 0
 *   retido na fonte  nada a pagar, mas houve IR descontado no resgate
 *   sem imposto      houve movimento e não houve imposto de nenhuma natureza
 *
 * "Isento" e "prejuízo" ficam de fora daqui de propósito: eles existem por
 * apuração, e é a tela do MÊS que os mostra, um bloco por eixo. O link da
 * linha leva exatamente para lá.
 */
export type SituacaoDoMes = 'SEM_APURACAO' | 'A_PAGAR' | 'RETIDO' | 'SEM_IMPOSTO';

export function situacaoDoMes(month: MonthlyTaxReport): SituacaoDoMes {
  const moveu =
    month.stocks.swing !== null ||
    month.stocks.day !== null ||
    month.crypto !== null ||
    month.fixedIncome.redemptions.length > 0;
  if (!moveu) return 'SEM_APURACAO';
  if (hasValue(month.totalTaxDueViaDarf)) return 'A_PAGAR';
  if (hasValue(month.totalIrWithheldAtSource)) return 'RETIDO';
  return 'SEM_IMPOSTO';
}

const SITUACAO_LABEL: Record<SituacaoDoMes, string> = {
  SEM_APURACAO: 'sem apuração',
  A_PAGAR: 'a pagar',
  RETIDO: 'retido na fonte',
  SEM_IMPOSTO: 'sem imposto',
};

@Component({
  selector: 'app-annual-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TermComponent,
    RouterLink,
    MoneyPipe,
    CardComponent,
    DataTableDirective,
    SignedValueComponent,
    IconTileComponent,
  ],
  templateUrl: './annual-report.component.html',
  styleUrl: './annual-report.component.scss',
})
export class AnnualReportComponent {
  private readonly service = inject(TaxService);

  /** Ano apurado. Vem por input: o seletor é da tela do Fiscal. */
  readonly year = input.required<number>();

  protected readonly report = signal<AnnualTaxReport | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');

  protected readonly due = computed(() => hasValue(this.report()?.totalTaxDueViaDarf));

  protected readonly classRows = computed<ClassRow[]>(() => {
    const data = this.report();
    if (!data) return [];
    return [
      { label: 'Ações e BDR — swing trade', summary: data.stocks.swing },
      { label: 'Ações e BDR — day trade', summary: data.stocks.day },
      { label: 'Cripto', summary: data.crypto },
    ];
  });

  constructor() {
    effect(() => this.load(this.year()));
  }

  private load(year: number): void {
    this.loading.set(true);
    this.loadError.set('');
    this.service.annual(year).subscribe({
      next: (report) => {
        this.report.set(report);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível apurar este ano.');
      },
    });
  }

  protected monthParam(month: MonthlyTaxReport): string {
    return month.referenceMonth.slice(0, 7);
  }

  protected shortMonth(month: MonthlyTaxReport): string {
    return monthLabel(this.monthParam(month));
  }

  /** Houve movimento fiscal no mês? Sem isso, a linha fica esmaecida. */
  protected moved(month: MonthlyTaxReport): boolean {
    return situacaoDoMes(month) !== 'SEM_APURACAO';
  }

  protected situacao(month: MonthlyTaxReport): SituacaoDoMes {
    return situacaoDoMes(month);
  }

  protected situacaoLabel(month: MonthlyTaxReport): string {
    return SITUACAO_LABEL[situacaoDoMes(month)];
  }

  /**
   * O total vendido do mês não vem agregado na resposta e somá-lo aqui seria
   * derivar valor monetário — então a coluna mostra o vendido de cada
   * apuração, ou traço quando não houve venda.
   */
  protected soldIn(month: MonthlyTaxReport): string {
    const sold = [month.stocks.swing, month.stocks.day, month.crypto]
      .filter((item) => item !== null)
      .map((item) => item.totalSold);
    return sold.length === 0 ? '—' : sold.map((value) => formatMoney(value)).join(' + ');
  }

  protected date(value: string): string {
    const [year, month, day] = value.slice(0, 10).split('-');
    return `${day}/${month}/${year}`;
  }
}
