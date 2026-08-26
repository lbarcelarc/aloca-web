import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AssetClass } from '../../../core/models/portfolio.models';
import { RouterLink } from '@angular/router';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { DashboardStore } from '../dashboard.store';
import { ButtonDirective } from '../../../shared/directives/button.directive';

const CLASS_LABELS: Record<AssetClass, string> = {
  ACAO: 'Ações',
  BDR: 'BDRs',
  CRIPTO: 'Cripto',
  RENDA_FIXA: 'Renda fixa',
};

const CLASS_COLORS: Record<AssetClass, string> = {
  ACAO: '#1d4ed8',
  BDR: '#7c3aed',
  CRIPTO: '#b45309',
  RENDA_FIXA: '#047857',
};

@Component({
  selector: 'app-patrimony-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe, ButtonDirective, RouterLink],
  templateUrl: './patrimony-block.component.html',
  styleUrl: './patrimony-block.component.scss',
})
export class PatrimonyBlockComponent {
  protected readonly store = inject(DashboardStore);
  protected readonly state = this.store.summary;

  protected readonly composition = computed(() => this.state().data?.compositionByClass ?? []);

  /**
   * Aviso de cobertura da renda fixa indexada. `null` na maioria das
   * respostas — quando vem, o patrimônio acima está apurado só até onde a
   * série do CDI alcança.
   */
  protected readonly coverageWarning = computed(
    () => this.state().data?.fixedIncomeCoverageWarning ?? '',
  );

  protected readonly label = (assetClass: AssetClass) => CLASS_LABELS[assetClass];
  protected readonly color = (assetClass: AssetClass) => CLASS_COLORS[assetClass];

  /** Geometria da barra: o percentual já vem pronto da API. */
  protected width(percentage: string): number {
    const value = Number(percentage);
    return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  }
}
