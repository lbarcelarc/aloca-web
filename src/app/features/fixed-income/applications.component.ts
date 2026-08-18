import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  FixedIncomeApplication,
  RedemptionSimulation,
} from '../../core/models/fixed-income.models';
import { CustodiansService } from '../../core/services/custodians.service';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';
import { ModalComponent } from '../../shared/components/modal.component';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { ApplicationFormComponent, today } from './application-form.component';
import { RedemptionComponent } from './redemption.component';
import { FixedIncomeService } from './services/fixed-income.service';
import { formatRate, isExempt } from './utils/tax-notes';

/** Valor de hoje de uma aplicação ativa, carregado linha a linha. */
interface CurrentValue {
  loading: boolean;
  simulation: RedemptionSimulation | null;
}

@Component({
  selector: 'app-applications',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ColdStartNoticeComponent,
    ModalComponent,
    MoneyPipe,
    ApplicationFormComponent,
    RedemptionComponent,
  ],
  template: `
    <section class="feature">
      <header class="page-header">
        <h1>Renda fixa</h1>
        <button type="button" class="btn" (click)="creating.set(true)">Nova aplicação</button>
      </header>

      <app-cold-start-notice />

      @if (actionError()) {
        <p class="form-error" role="alert">{{ actionError() }}</p>
      }

      @if (loading()) {
        <p class="muted">Carregando…</p>
      } @else if (loadError()) {
        <p class="form-error" role="alert">{{ loadError() }}</p>
      } @else if (applications().length === 0) {
        <div class="empty-state">
          <h2>Nenhuma aplicação cadastrada</h2>
          <p>
            Uma aplicação de renda fixa é indivisível: tem valor aplicado, data e taxa contratada, e
            rende por juros compostos até o resgate. Cadastre a primeira para acompanhar quanto ela
            vale hoje e quanto sobraria depois do imposto.
          </p>
          <button type="button" class="btn" (click)="creating.set(true)">Nova aplicação</button>
        </div>
      } @else {
        <h2 class="section">Ativas</h2>
        @if (active().length === 0) {
          <p class="muted">Nenhuma aplicação ativa.</p>
        } @else {
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Papel</th>
                  <th>Custodiante</th>
                  <th>Aplicado em</th>
                  <th class="numeric">Valor aplicado</th>
                  <th class="numeric">Taxa</th>
                  <th class="numeric">Valor hoje</th>
                  <th class="numeric">Ações</th>
                </tr>
              </thead>
              <tbody>
                @for (application of active(); track application.id) {
                  <tr>
                    <td>
                      <span class="badge">{{ application.paperType }}</span>
                      @if (exempt(application.paperType)) {
                        <span class="tag">isenta de IR</span>
                      }
                    </td>
                    <td>{{ custodianName(application.custodianId) }}</td>
                    <td>{{ date(application.applicationDate) }}</td>
                    <td class="numeric">{{ application.principal | money }}</td>
                    <td class="numeric">
                      {{ rate(application.contractedRate) }}
                      <span class="sub">{{ application.indexType }}</span>
                    </td>
                    <td class="numeric">
                      <!-- A lista da API não traz valor acumulado: cada linha
                           pede a própria simulação com a data de hoje, em
                           paralelo, e uma falha isolada não derruba a tabela. -->
                      @if (current()[application.id]; as value) {
                        @if (value.loading) {
                          <span class="muted">calculando…</span>
                        } @else if (value.simulation; as simulation) {
                          {{ simulation.grossValue | money }}
                          <span class="sub"> líquido hoje: {{ simulation.netValue | money }} </span>
                        } @else {
                          <span class="muted" title="Não foi possível calcular agora">—</span>
                        }
                      }
                    </td>
                    <td class="numeric actions">
                      <button type="button" class="btn link" (click)="redeeming.set(application)">
                        Simular resgate
                      </button>
                      <button
                        type="button"
                        class="btn link danger-link"
                        (click)="confirming.set(application)"
                      >
                        Excluir
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }

        @if (redeemed().length > 0) {
          <h2 class="section">Resgatadas</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Papel</th>
                  <th>Custodiante</th>
                  <th>Período</th>
                  <th class="numeric">Valor aplicado</th>
                  <th class="numeric">Bruto</th>
                  <th class="numeric">IOF</th>
                  <th class="numeric">IR</th>
                  <th class="numeric">Líquido</th>
                </tr>
              </thead>
              <tbody>
                <!-- Tudo aqui é o que a API persistiu no resgate; nada é
                     recalculado nem simulado de novo. -->
                @for (application of redeemed(); track application.id) {
                  <tr>
                    <td>
                      <span class="badge">{{ application.paperType }}</span>
                    </td>
                    <td>{{ custodianName(application.custodianId) }}</td>
                    <td>
                      {{ date(application.applicationDate) }} →
                      {{ date(application.redemptionDate) }}
                    </td>
                    <td class="numeric">{{ application.principal | money }}</td>
                    <td class="numeric">{{ application.grossRedemptionValue | money }}</td>
                    <td class="numeric deduction">{{ application.iofWithheld | money }}</td>
                    <td class="numeric deduction">{{ application.irWithheld | money }}</td>
                    <td class="numeric strong">{{ application.netRedemptionValue | money }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      }

      @if (creating()) {
        <app-application-form (saved)="onCreated()" (dismissed)="creating.set(false)" />
      }

      @if (redeeming(); as application) {
        <app-redemption
          [application]="application"
          [custodianName]="custodianName(application.custodianId)"
          (redeemed)="onRedeemed()"
          (dismissed)="redeeming.set(null)"
        />
      }

      @if (confirming(); as application) {
        <app-modal title="Excluir aplicação" (dismiss)="confirming.set(null)">
          <p>
            Excluir a aplicação de {{ application.principal | money }} em
            <strong>{{ application.paperType }}</strong> ({{
              custodianName(application.custodianId)
            }})?
          </p>
          <p class="muted">
            Serve para desfazer um cadastro errado. Para registrar a saída do dinheiro, use "Simular
            resgate" — o resgate guarda os valores e o imposto retido.
          </p>
          <div class="form-actions">
            <button type="button" class="btn secondary" (click)="confirming.set(null)">
              Cancelar
            </button>
            <button
              type="button"
              class="btn danger"
              [disabled]="busy()"
              (click)="remove(application)"
            >
              Excluir
            </button>
          </div>
        </app-modal>
      }
    </section>
  `,
  styles: `
    .feature {
      padding: 1.5rem 2rem 3rem;
    }
    h2.section {
      margin: 2rem 0 0.75rem;
      font-size: 1.0625rem;
    }
    h2.section:first-of-type {
      margin-top: 0;
    }
    .tag {
      margin-left: 0.5rem;
      color: #065f46;
      font-size: 0.75rem;
      font-weight: 600;
    }
    .sub {
      display: block;
      color: #6b7280;
      font-size: 0.75rem;
      font-weight: 400;
    }
    td.deduction {
      color: #b3261e;
    }
    td.strong {
      font-weight: 600;
    }
    td.actions {
      white-space: nowrap;
    }
    td.actions .btn.link + .btn.link {
      margin-left: 0.75rem;
    }
    .btn.link.danger-link {
      color: #b3261e;
    }
  `,
})
export class ApplicationsComponent {
  private readonly service = inject(FixedIncomeService);
  private readonly custodians = inject(CustodiansService);

  protected readonly applications = signal<FixedIncomeApplication[]>([]);
  protected readonly current = signal<Record<string, CurrentValue>>({});
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly actionError = signal('');
  protected readonly busy = signal(false);

  protected readonly creating = signal(false);
  protected readonly redeeming = signal<FixedIncomeApplication | null>(null);
  protected readonly confirming = signal<FixedIncomeApplication | null>(null);

  protected readonly active = computed(() =>
    this.applications().filter((application) => application.status === 'ATIVA'),
  );
  protected readonly redeemed = computed(() =>
    this.applications().filter((application) => application.status === 'RESGATADA'),
  );

  protected readonly rate = formatRate;
  protected readonly exempt = isExempt;

  constructor() {
    this.custodians.ensureLoaded();
    this.load();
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

  private setCurrent(id: string, value: CurrentValue): void {
    this.current.update((all) => ({ ...all, [id]: value }));
  }

  protected custodianName(id: string): string {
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
