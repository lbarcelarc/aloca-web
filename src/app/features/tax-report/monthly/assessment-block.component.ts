import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TaxAssessment } from '../../../core/models/tax.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  ExemptionScope,
  carriedForwardNote,
  exemptionNote,
  hasValue,
  isLoss,
  lossNote,
} from '../utils/tax-notes';

/**
 * Uma apuração — swing, day trade ou cripto — como bloco legível.
 *
 * Os números saem prontos da API; o componente só escolhe rótulo e explicação.
 * Cada bloco carrega o próprio "imposto devido": nenhuma soma entre
 * modalidades acontece aqui nem em lugar nenhum, porque elas não se compensam.
 */
@Component({
  selector: 'app-assessment-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyPipe],
  template: `
    <div class="assessment">
      <header>
        <h4>{{ title() }}</h4>
        @if (assessment().isExempt) {
          <span class="badge exempt">Isento</span>
        }
      </header>

      <dl>
        <div>
          <dt>Vendido no mês</dt>
          <dd>{{ assessment().totalSold | money }}</dd>
        </div>
        <div>
          <dt>{{ loss() ? 'Prejuízo' : 'Lucro' }}</dt>
          <dd [class.negative]="loss()">{{ assessment().grossResult | money }}</dd>
        </div>
        @if (carried()) {
          <div>
            <dt>Prejuízo compensado</dt>
            <dd>{{ assessment().lossCarriedForward | money }}</dd>
          </div>
        }
        <div>
          <dt>Base tributável</dt>
          <dd>{{ assessment().taxableGain | money }}</dd>
        </div>
        <div class="tax">
          <dt>Imposto devido</dt>
          <dd>{{ assessment().taxDue | money }}</dd>
        </div>
      </dl>

      @if (exemption()) {
        <p class="note">{{ exemption() }}</p>
      }
      @if (carriedNote()) {
        <p class="note muted">{{ carriedNote() }}</p>
      }
      @if (lossForward()) {
        <p class="note muted">{{ lossForward() }}</p>
      }
    </div>
  `,
  styles: `
    .assessment {
      flex: 1 1 16rem;
      padding: 0.85rem 1rem;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      background: #fff;
    }
    header {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-bottom: 0.5rem;
    }
    h4 {
      margin: 0;
      font-size: 0.9375rem;
    }
    .badge.exempt {
      background: #ecfdf5;
      color: #065f46;
    }
    dl {
      margin: 0;
    }
    dl > div {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.25rem 0;
      font-size: 0.875rem;
    }
    dt {
      color: #4b5563;
    }
    dd {
      margin: 0;
      font-variant-numeric: tabular-nums;
    }
    dd.negative {
      color: #b3261e;
    }
    .tax {
      margin-top: 0.35rem;
      padding-top: 0.5rem;
      border-top: 1px solid #f1f3f5;
      font-weight: 600;
    }
    .note {
      margin: 0.6rem 0 0;
      font-size: 0.8125rem;
      line-height: 1.45;
    }
  `,
})
export class AssessmentBlockComponent {
  readonly title = input.required<string>();
  readonly assessment = input.required<TaxAssessment>();
  readonly scope = input.required<ExemptionScope>();

  protected readonly loss = computed(() => isLoss(this.assessment().grossResult));
  protected readonly carried = computed(() => hasValue(this.assessment().lossCarriedForward));
  protected readonly exemption = computed(() => exemptionNote(this.assessment(), this.scope()));
  protected readonly carriedNote = computed(() => carriedForwardNote(this.assessment()));
  protected readonly lossForward = computed(() => lossNote(this.assessment()));
}
