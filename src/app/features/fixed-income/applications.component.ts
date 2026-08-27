import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  FixedIncomeApplication,
  RedemptionSimulation,
} from '../../core/models/fixed-income.models';
import { CustodiansService } from '../../core/services/custodians.service';
import { ModalComponent } from '../../shared/components/modal.component';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { ApplicationFormComponent, today } from './application-form.component';
import { RedemptionComponent } from './redemption.component';
import { FixedIncomeService } from './services/fixed-income.service';
import { isExempt, rateLabel } from './utils/tax-notes';
import { rateModeOf } from '../../core/models/fixed-income.models';
import { CardComponent } from '../../shared/components/card.component';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { ButtonDirective } from '../../shared/directives/button.directive';
import { BadgeDirective } from '../../shared/directives/badge.directive';
import { DataTableDirective } from '../../shared/directives/data-table.directive';
import { toId } from '../../shared/format/id';

/** Valor de hoje de uma aplicação ativa, carregado linha a linha. */
interface CurrentValue {
  loading: boolean;
  simulation: RedemptionSimulation | null;
}

@Component({
  selector: 'app-applications',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ModalComponent,
    MoneyPipe,
    ApplicationFormComponent,
    RedemptionComponent,
    CardComponent,
    EmptyStateComponent,
    RouterLink,
    ButtonDirective,
    BadgeDirective,
    DataTableDirective,
  ],
  templateUrl: './applications.component.html',
  styleUrl: './applications.component.scss',
})
export class ApplicationsComponent {
  private readonly service = inject(FixedIncomeService);
  private readonly route = inject(ActivatedRoute);
  protected readonly custodians = inject(CustodiansService);
  private readonly params = toSignal(this.route.queryParamMap);

  /**
   * Aplicação apontada por link (`?application=<id>`) — hoje só a partir do
   * resgate no relatório de IR. Serve para destacar a linha; nada mais depende
   * dela, e um id inexistente simplesmente não casa com linha nenhuma.
   */
  protected readonly highlighted = computed(() => toId(this.params()?.get('application')));

  /** Quem chegou por "Adicionar investimento" já entra com o formulário aberto. */
  private readonly openByLink = computed(() => this.params()?.get('novo') === '1');

  protected readonly applications = signal<FixedIncomeApplication[]>([]);
  /**
   * Chave numérica: o id da aplicação. Em JS a chave do objeto vira texto de
   * qualquer forma, e ler com `current()[42]` funciona — o tipo aqui é para
   * quem lê o código não achar que a chave é outra coisa.
   */
  protected readonly current = signal<Record<number, CurrentValue>>({});
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly actionError = signal('');
  protected readonly busy = signal(false);

  /**
   * `?novo=1` abre o formulário direto — é assim que a porta única de
   * "Adicionar investimento" entrega quem escolheu renda fixa, sem obrigar a
   * pessoa a achar o botão na tela.
   */
  protected readonly creating = signal(false);
  protected readonly redeeming = signal<FixedIncomeApplication | null>(null);
  protected readonly confirming = signal<FixedIncomeApplication | null>(null);

  protected readonly active = computed(() =>
    this.applications().filter((application) => application.status === 'ATIVA'),
  );
  protected readonly redeemed = computed(() =>
    this.applications().filter((application) => application.status === 'RESGATADA'),
  );

  /**
   * A frase da taxa, escolhida pelo MODO — `115% do CDI` num indexado,
   * `13,65% a.a.` num de taxa resolvida. A listagem não pode assumir que há
   * taxa efetiva: `contractedRate` chega nulo em papel indexado, e imprimi-lo
   * direto daria "—" para toda aplicação de CDI.
   */
  protected readonly rate = rateLabel;
  protected readonly exempt = isExempt;

  /**
   * O indexador embaixo da taxa — e VAZIO no papel indexado, onde a frase
   * principal já o nomeia ("115% do CDI"). Repetir "CDI" logo abaixo faria a
   * célula parecer duas informações quando é uma.
   */
  protected rateSub(application: FixedIncomeApplication): string {
    return rateModeOf(application) === 'INDEXED' ? '' : application.indexType;
  }

  constructor() {
    this.custodians.ensureLoaded();
    this.load();
    // A porta única entrega aqui com o formulário já aberto: quem escolheu
    // "apliquei em renda fixa" não deveria ter de achar o botão de novo.
    effect(() => {
      if (this.openByLink()) this.creating.set(true);
    });
  }

  private load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.service.list().subscribe({
      next: (applications) => {
        this.applications.set(applications);
        this.loading.set(false);
        this.loadCurrentValues(applications);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível carregar as aplicações.');
      },
    });
  }

  /**
   * Valor de hoje, uma simulação por aplicação ativa.
   *
   * A listagem não devolve valor acumulado, e calcular juros compostos no front
   * está fora de questão — então cada linha pergunta à API. As chamadas saem em
   * paralelo depois que a tabela já apareceu, cada uma com seu estado; a que
   * falhar deixa a linha com "—" sem afetar as outras.
   *
   * Só entram aplicações ATIVAS porque "valor hoje" só existe para elas: a
   * resgatada mostra o que a API persistiu no resgate, na tabela de baixo.
   */
  private loadCurrentValues(applications: FixedIncomeApplication[]): void {
    const date = today();
    const actives = applications.filter((application) => application.status === 'ATIVA');

    this.current.set(
      Object.fromEntries(
        actives.map((application) => [application.id, { loading: true, simulation: null }]),
      ),
    );

    for (const application of actives) {
      this.service.simulate(application.id, date).subscribe({
        next: (simulation) => this.setCurrent(application.id, { loading: false, simulation }),
        error: () => this.setCurrent(application.id, { loading: false, simulation: null }),
      });
    }
  }

  private setCurrent(id: number, value: CurrentValue): void {
    this.current.update((all) => ({ ...all, [id]: value }));
  }

  protected custodianName(id: number): string {
    return this.custodians.custodians().find((custodian) => custodian.id === id)?.name ?? '—';
  }

  protected date(value: string | null): string {
    if (!value) return '—';
    const [year, month, day] = value.slice(0, 10).split('-');
    return `${day}/${month}/${year}`;
  }

  protected onCreated(): void {
    this.creating.set(false);
    this.load();
  }

  protected onRedeemed(): void {
    this.redeeming.set(null);
    this.load();
  }

  protected remove(application: FixedIncomeApplication): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.actionError.set('');
    this.service.remove(application.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.confirming.set(null);
        this.load();
      },
      error: () => {
        this.busy.set(false);
        this.confirming.set(null);
        this.actionError.set('Não foi possível excluir a aplicação.');
      },
    });
  }
}
