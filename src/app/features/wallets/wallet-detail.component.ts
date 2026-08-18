import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { FixedIncomeApplication } from '../../core/models/fixed-income.models';
import { Position } from '../../core/models/portfolio.models';
import { Wallet, WalletAssignment } from '../../core/models/wallet.models';
import { PositionsService } from '../../core/services/positions.service';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { QuantityPipe } from '../../shared/pipes/quantity.pipe';
import { FixedIncomeService } from '../fixed-income/services/fixed-income.service';
import { WalletsService } from '../../core/services/wallets.service';
import { TransferApplicationComponent } from './transfer-application.component';
import { TransferPositionComponent } from './transfer-position.component';
import { WalletItem, applicationsOf, isZeroed, itemsOf } from './utils/wallet-content';

@Component({
  selector: 'app-wallet-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    ColdStartNoticeComponent,
    MoneyPipe,
    QuantityPipe,
    TransferPositionComponent,
    TransferApplicationComponent,
  ],
  template: `
    <section class="feature">
      <header class="page-header">
        <div>
          <a class="back" routerLink="/wallets">← Carteiras</a>
          <h1>{{ wallet()?.name ?? 'Carteira' }}</h1>
        </div>
      </header>

      <app-cold-start-notice />

      @if (moved(); as note) {
        <p class="moved" role="status">{{ note }}</p>
      }

      @if (loading()) {
        <p class="muted">Carregando…</p>
      } @else if (loadError()) {
        <p class="form-error" role="alert">{{ loadError() }}</p>
      } @else if (!wallet()) {
        <div class="empty-state">
          <h2>Carteira não encontrada</h2>
          <p>Ela pode ter sido excluída em outra aba.</p>
          <a class="btn" routerLink="/wallets">Voltar para as carteiras</a>
        </div>
      } @else {
        <h2 class="section">Posições</h2>
        @if (items().length === 0) {
          <p class="muted">Nenhuma posição nesta carteira.</p>
        } @else {
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ativo</th>
                  <th>Custodiante</th>
                  <th class="numeric">Quantidade</th>
                  <th class="numeric">Preço médio</th>
                  <th class="numeric">Custo</th>
                  <th class="numeric">Ações</th>
                </tr>
              </thead>
              <tbody>
                @for (item of items(); track item.assignment.id) {
                  <tr>
                    @if (item.position; as position) {
                      <td>
                        <strong>{{ position.asset.ticker }}</strong>
                        <span class="sub">{{ position.asset.name }}</span>
                      </td>
                      <!-- Ativo e custodiante sempre juntos: o mesmo papel em
                           duas corretoras são duas posições independentes, e
                           cada uma pode estar numa carteira diferente. -->
                      <td>{{ position.custodian.name }}</td>
                      <td class="numeric">
                        {{ position.quantity | quantity }}
                        @if (zeroed(position)) {
                          <span class="sub">posição zerada</span>
                        }
                      </td>
                      <td class="numeric">{{ position.avgPrice | money: 8 }}</td>
                      <td class="numeric">{{ position.totalCost | money }}</td>
                      <td class="numeric">
                        <button type="button" class="btn link" (click)="transferring.set(item)">
                          Mover
                        </button>
                      </td>
                    } @else {
                      <td colspan="5" class="muted">
                        Posição atribuída a esta carteira, mas ausente da listagem de posições.
                      </td>
                      <td class="numeric"></td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (hasZeroed()) {
            <p class="muted footnote">
              Posição zerada é ativo vendido por inteiro. Ela continua atribuída à carteira e ainda
              impede excluí-la — mova-a para outra carteira se quiser esvaziar esta.
            </p>
          }
        }

        <h2 class="section">Renda fixa</h2>
        @if (applications().length === 0) {
          <p class="muted">Nenhuma aplicação de renda fixa nesta carteira.</p>
        } @else {
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Papel</th>
                  <th>Aplicado em</th>
                  <th class="numeric">Valor aplicado</th>
                  <th class="numeric">Ações</th>
                </tr>
              </thead>
              <tbody>
                @for (application of applications(); track application.id) {
                  <tr>
                    <td>
                      <span class="badge">{{ application.paperType }}</span>
                    </td>
                    <td>{{ date(application.applicationDate) }}</td>
                    <td class="numeric">{{ application.principal | money }}</td>
                    <td class="numeric">
                      <button
                        type="button"
                        class="btn link"
                        (click)="movingApplication.set(application)"
                      >
                        Mover
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      }

      @if (movingApplication(); as application) {
        <app-transfer-application
          [application]="application"
          [origin]="wallet()!"
          (moved)="onApplicationMoved($event, application.paperType)"
          (dismissed)="movingApplication.set(null)"
        />
      }

      @if (transferring(); as item) {
        @if (item.position; as position) {
          <app-transfer-position
            [position]="position"
            [origin]="wallet()!"
            (moved)="onMoved($event, position.asset.ticker, position.custodian.name)"
            (dismissed)="transferring.set(null)"
          />
        }
      }
    </section>
  `,
  styles: `
    .feature {
      padding: 1.5rem 2rem 3rem;
    }
    .back {
      display: inline-block;
      margin-bottom: 0.35rem;
      color: #4b5563;
      font-size: 0.875rem;
      text-decoration: none;
    }
    .page-header h1 {
      margin: 0;
    }
    h2.section {
      margin: 2rem 0 0.75rem;
      font-size: 1.0625rem;
    }
    h2.section:first-of-type {
      margin-top: 0;
    }
    .sub {
      display: block;
      color: #6b7280;
      font-size: 0.75rem;
      font-weight: 400;
    }
    .footnote {
      margin: 0.5rem 0 0;
      max-width: 46rem;
      font-size: 0.8125rem;
    }
    .moved {
      margin: 0 0 1rem;
      padding: 0.75rem 1rem;
      border: 1px solid #a7f3d0;
      border-radius: 8px;
      background: #ecfdf5;
      color: #065f46;
      font-size: 0.875rem;
    }
    a.btn {
      display: inline-block;
      text-decoration: none;
    }
  `,
})
export class WalletDetailComponent {
  private readonly wallets = inject(WalletsService);
  private readonly positions = inject(PositionsService);
  private readonly fixedIncome = inject(FixedIncomeService);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap);

  private readonly assignments = signal<WalletAssignment[]>([]);
  private readonly allPositions = signal<Position[]>([]);
  private readonly allApplications = signal<FixedIncomeApplication[]>([]);

  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly moved = signal('');
  protected readonly transferring = signal<WalletItem | null>(null);
  protected readonly movingApplication = signal<FixedIncomeApplication | null>(null);

  protected readonly walletId = computed(() => this.params()?.get('id') ?? '');
  protected readonly wallet = computed<Wallet | undefined>(() =>
    this.wallets.wallets().find((item) => item.id === this.walletId()),
  );

  protected readonly items = computed(() =>
    itemsOf(this.walletId(), this.assignments(), this.allPositions()),
  );
  protected readonly applications = computed(() =>
    applicationsOf(this.walletId(), this.allApplications()),
  );
  protected readonly hasZeroed = computed(() =>
    this.items().some((item) => isZeroed(item.position)),
  );

  protected readonly zeroed = isZeroed;

  constructor() {
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.loadError.set('');
    forkJoin({
      wallets: this.wallets.list(),
      assignments: this.wallets.assignments(),
      // `includeZero`: a posição vendida por inteiro continua atribuída à
      // carteira e ainda impede excluí-la — esconder isso aqui faria a tela
      // mostrar uma carteira "vazia" que a API se recusa a remover.
      positions: this.positions.list(true),
      applications: this.fixedIncome.list(),
    }).subscribe({
      next: ({ assignments, positions, applications }) => {
        this.assignments.set(assignments);
        this.allPositions.set(positions);
        this.allApplications.set(applications);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível carregar o conteúdo da carteira.');
      },
    });
  }

  protected date(value: string): string {
    const [year, month, day] = value.slice(0, 10).split('-');
    return `${day}/${month}/${year}`;
  }

  /** A confirmação repete que a aplicação não foi resgatada nem reaplicada. */
  protected onApplicationMoved(destination: Wallet, paperType: string): void {
    this.movingApplication.set(null);
    this.moved.set(
      `A aplicação em ${paperType} agora está em ${destination.name}. ` +
        'Nada foi resgatado nem reaplicado — o rendimento e o imposto seguem iguais.',
    );
    this.load();
  }

  /** A confirmação repete que nada foi comprado nem vendido. */
  protected onMoved(destination: Wallet, ticker: string, custodian: string): void {
    this.transferring.set(null);
    this.moved.set(
      `${ticker} (${custodian}) agora está em ${destination.name}. Nada foi comprado nem vendido.`,
    );
    this.load();
  }
}
