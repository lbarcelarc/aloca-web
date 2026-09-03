import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TaxAssessment } from '../../../core/models/tax.models';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { SignedValueComponent } from '../../../shared/components/signed-value.component';
import { BadgeDirective } from '../../../shared/directives/badge.directive';
import {
  ExemptionScope,
  carriedForwardNote,
  exemptionNote,
  hasValue,
  isLoss,
  lossNote,
} from '../utils/tax-notes';
import { TermComponent } from '../../../shared/components/term.component';
import { CardComponent } from '../../../shared/components/card.component';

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
  imports: [TermComponent, MoneyPipe, SignedValueComponent, BadgeDirective, CardComponent],
  templateUrl: './assessment-block.component.html',
  styleUrl: './assessment-block.component.scss',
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
