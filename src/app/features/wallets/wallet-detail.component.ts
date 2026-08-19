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
import { CardComponent } from '../../shared/components/card.component';
import { EmptyStateComponent } from '../../shared/components/empty-state.component';
import { ButtonDirective } from '../../shared/directives/button.directive';
import { BadgeDirective } from '../../shared/directives/badge.directive';
import { DataTableDirective } from '../../shared/directives/data-table.directive';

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
    CardComponent,
    EmptyStateComponent,
    ButtonDirective,
    BadgeDirective,
    DataTableDirective,
  ],
  templateUrl: './wallet-detail.component.html',
  styleUrl: './wallet-detail.component.scss',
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
