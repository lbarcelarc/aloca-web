import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import {
  FixedIncomeApplication,
  RedemptionSimulation,
  rateModeOf,
} from '../../core/models/fixed-income.models';
import { ModalComponent } from '../../shared/components/modal.component';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { FixedIncomeService } from './services/fixed-income.service';
import {
  exemptionNote,
  formatRate,
  hasCharge,
  iofNote,
  irNote,
  isExempt,
  rateLabel,
} from './utils/tax-notes';
import { today } from './application-form.component';
import { ButtonDirective } from '../../shared/directives/button.directive';
import { BadgeDirective } from '../../shared/directives/badge.directive';
import { TermComponent } from '../../shared/components/term.component';
import { ControlA11yDirective } from '../../shared/a11y/control-a11y.directive';

/**
 * Simulação de resgate e, a partir dela, o resgate efetivo.
 *
 * A tela existe para responder uma pergunta: quanto do bruto sobra depois do
 * imposto. Por isso o resultado é uma cascata — principal e rendimento formam o
 * bruto, IOF e IR descem dele, e o líquido fecha embaixo — e cada dedução vem
 * com o motivo ao lado, não num rodapé.
 *
 * Nenhum valor é calculado aqui: principal vem do cadastro, todo o resto vem da
 * simulação da API.
 *
 * ---
 * COBERTURA DO INDEXADOR — o que a tela faz com um número PARCIAL
 *
 * Num papel indexado o rendimento sai da série real do CDI, e a série tem
 * ponta: a taxa de ontem costuma sair só amanhã. A API nunca extrapola — ela
 * apura até onde a série chega e DIZ até onde foi, em `coverage`.
 *
 * As duas rotas divergem de propósito, e a tela segue a divergência:
 *
 * - **Simular aceita cobertura parcial.** O número é real, e é parcial; a
 *   nota da API aparece colada nele. Recusar a simulação todo dia em que a
 *   taxa de ontem ainda não saiu seria pior e não protegeria ninguém.
 * - **Registrar o resgate não aceita**, e responde 409. O resgate GRAVA
 *   valores finais: registrar com a série curta congelaria, em definitivo, um
 *   valor menor que o devido. A tela por isso nem oferece o botão enquanto a
 *   cobertura está incompleta — e ainda assim trata o 409, porque a ponta da
 *   série pode virar entre a simulação e o clique.
 *
 * O 409 não é erro de quem clicou: é "a taxa daquele dia ainda não foi
 * publicada". O 503 é outra coisa — a fonte fora do ar —, e as duas ganham
 * frase e ação próprias em vez de caírem no mesmo vermelho genérico.
 */
@Component({
  selector: 'app-redemption',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ControlA11yDirective,
    TermComponent,
    ReactiveFormsModule,
    ModalComponent,
    MoneyPipe,
    ButtonDirective,
    BadgeDirective,
  ],
  templateUrl: './redemption.component.html',
  styleUrl: './redemption.component.scss',
})
export class RedemptionComponent implements OnInit {
  readonly application = input.required<FixedIncomeApplication>();
  readonly custodianName = input<string>('—');

  readonly redeemed = output<FixedIncomeApplication>();
  readonly dismissed = output<void>();

  private readonly service = inject(FixedIncomeService);

  protected readonly date = new FormControl(today(), {
    nonNullable: true,
    validators: [Validators.required],
  });

  protected readonly result = signal<RedemptionSimulation | null>(null);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<ApiFailure | null>(null);
  protected readonly confirming = signal(false);

  /** Frase da taxa contratada, pelo modo — nunca "% a.a." num indexado. */
  protected readonly contracted = computed(() => rateLabel(this.application()));
  protected readonly indexed = computed(() => rateModeOf(this.application()) === 'INDEXED');

  /** Até onde a série alcançou. `null` em papel de taxa já resolvida. */
  protected readonly coverage = computed(() => this.result()?.coverage ?? null);

  /**
   * O valor exibido é PARCIAL: a série não alcançou a data pedida. Enquanto
   * isso vale, o resgate não é oferecido — a API o recusaria com 409, e um
   * botão que existe só para recusar é pior do que a explicação.
   */
  protected readonly partial = computed(() => {
    const coverage = this.coverage();
    return !!coverage && !coverage.complete;
  });

  protected readonly exempt = computed(() => isExempt(this.application().paperType));
  protected readonly exemption = computed(() => exemptionNote(this.application().paperType));
  protected readonly appliedOn = computed(() => brDate(this.application().applicationDate));
  protected readonly chosenOn = computed(() => brDate(this.date.value));
  /** A API recusa resgate na data da aplicação ou antes dela. */
  protected readonly minDate = computed(() => nextDay(this.application().applicationDate));

  protected readonly iofExplanation = computed(() => {
    const simulation = this.result();
    if (!simulation) return '';
    return iofNote(this.application().paperType, simulation.daysElapsed, simulation.iofWithheld);
  });

  protected readonly irExplanation = computed(() => {
    const simulation = this.result();
    if (!simulation) return '';
    return irNote(this.application().paperType, simulation.irRate, simulation.iofWithheld);
  });

  protected readonly rate = formatRate;
  protected readonly charged = hasCharge;

  ngOnInit(): void {
    this.simulate();
  }

  protected simulate(): void {
    if (this.date.invalid || this.loading()) return;
    this.loading.set(true);
    this.error.set(null);
    this.confirming.set(false);
    this.service.simulate(this.application().id, this.date.value).subscribe({
      next: (simulation) => {
        this.result.set(simulation);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.result.set(null);
        this.error.set(classify(error, 'Não foi possível simular o resgate.'));
      },
    });
  }

  /** Resgata na **mesma data** simulada: o que foi confirmado é o que persiste. */
  protected redeem(): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.service.redeem(this.application().id, this.date.value).subscribe({
      next: (application) => {
        this.saving.set(false);
        this.redeemed.emit(application);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        // Volta para a simulação: o 409 e o 503 não são becos, e a próxima
        // ação de quem os recebe é simular de novo, não confirmar de novo.
        this.confirming.set(false);
        this.error.set(classify(error, 'Não foi possível registrar o resgate.'));
      },
    });
  }
}

/** `YYYY-MM-DD` → `dd/mm/aaaa`, sem reinterpretar fuso. */
function brDate(date: string): string {
  const [year, month, day] = date.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

/** Dia seguinte a uma data ISO, para o `min` do seletor. */
function nextDay(date: string): string {
  const [year, month, day] = date.slice(0, 10).split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return next.toISOString().slice(0, 10);
}

/**
 * Uma recusa da API já classificada pelo que ela SIGNIFICA para quem está na
 * tela — não pelo número do status.
 *
 * `kind` decide a moldura e a ação oferecida; `message` é a frase da API,
 * exibida INTEIRA. Ela nomeia as datas ("publicada até 24/08, e o resgate
 * precisa dela até 25/08"), que é a única parte que diz o que fazer.
 */
interface ApiFailure {
  kind: 'coverage' | 'unavailable' | 'other';
  message: string;
}

/**
 * A API recusa em português e com frase única; ela é melhor que um genérico.
 *
 * 409 é COBERTURA: a série ainda não alcançou a data, e a saída é esperar a
 * publicação (costuma sair no dia útil seguinte) ou seguir simulando. 503 é a
 * FONTE fora do ar — o rendimento não é zero, é desconhecido. As duas
 * recusas são temporárias e nenhuma é erro de quem clicou, então nenhuma
 * delas se veste de falha genérica.
 */
function classify(error: unknown, fallback: string): ApiFailure {
  if (!(error instanceof HttpErrorResponse)) return { kind: 'other', message: fallback };
  if (error.status === 0) {
    return { kind: 'other', message: 'Não foi possível conectar. Verifique sua internet.' };
  }

  const kind = error.status === 409 ? 'coverage' : error.status === 503 ? 'unavailable' : 'other';

  const raw = (error.error as { message?: unknown } | null)?.message;
  if (typeof raw === 'string') return { kind, message: raw };
  if (Array.isArray(raw)) {
    return {
      kind,
      message: raw.filter((m): m is string => typeof m === 'string').join(' '),
    };
  }
  return { kind, message: fallback };
}
