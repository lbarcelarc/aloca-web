import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CardComponent } from '../../shared/components/card.component';

/**
 * "Adicionar investimento": escolhe o caminho, não junta os modelos.
 *
 * Renda variável e renda fixa continuam sendo dois cadastros diferentes
 * porque são coisas diferentes — quantidade e preço médio de um lado, valor
 * aplicado e taxa contratada do outro. Juntar os modelos quebraria preço médio
 * e apuração de IR, que é o que o app tem de melhor. O que se unifica aqui é a
 * ENTRADA: a pergunta é feita em linguagem de pessoa e o encaminhamento é
 * problema do app.
 *
 * A terceira opção (outros eventos do ledger) fica discreta de propósito:
 * dividendo, desdobramento e venda são reais e precisam existir, mas quem está
 * registrando o primeiro investimento não deveria esbarrar neles antes.
 */
@Component({
  selector: 'app-new-investment',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, CardComponent],
  templateUrl: './new-investment.component.html',
  styleUrl: './new-investment.component.scss',
})
export class NewInvestmentComponent {}
