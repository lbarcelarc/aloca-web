import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DashboardStore } from '../dashboard.store';
import { ButtonDirective } from '../../../shared/directives/button.directive';

/**
 * Primeiros passos, para quem chega numa conta sem nada.
 *
 * Não é tour nem checklist: não tem passo "concluído", não tem botão de pular
 * e não guarda estado nenhum. É a leitura do que existe — some sozinho quando
 * deixa de ser verdade, e volta se a pessoa apagar tudo.
 *
 * AS DUAS TRILHAS SOMEM SEPARADAS, de propósito. Se o cartão inteiro sumisse
 * no primeiro lançamento, quem registrou uma despesa perderia a orientação
 * sobre investimentos — que é a parte que ninguém descobre sozinho.
 *
 * "Já lançou alguma vez" olha TODOS os meses, não o corrente: quem lançou em
 * julho e não lançou em agosto não é usuário novo.
 */
@Component({
  selector: 'app-start-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ButtonDirective],
  templateUrl: './start-block.component.html',
  styleUrl: './start-block.component.scss',
})
export class StartBlockComponent {
  private readonly store = inject(DashboardStore);

  protected readonly hasInvestment = this.store.hasInvestment;
  protected readonly hasEntry = this.store.hasEntry;

  /**
   * Título honesto: "comece por aqui" para quem não começou; quando só uma
   * trilha falta, o título nomeia o que falta em vez de tratar a pessoa como
   * recém-chegada.
   */
  protected readonly title = computed(() => {
    if (!this.hasInvestment() && !this.hasEntry()) return 'Comece por aqui';
    if (!this.hasInvestment()) return 'Você ainda não registrou investimentos';
    return 'Você ainda não lançou receitas e despesas';
  });

  protected readonly bothOpen = this.store.empty;
}
