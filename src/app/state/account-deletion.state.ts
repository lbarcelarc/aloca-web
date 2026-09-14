import { Injectable, signal } from '@angular/core';
import { AccountDeletionReceipt } from '../core/models/auth.models';

/**
 * O RECIBO DA CONTA EXCLUÍDA, entre a tela que apagou e a tela que o mostra.
 *
 * ⚠️ **Ele precisa de estado compartilhado porque a SESSÃO ACABA no meio do
 * caminho.** A exclusão responde 200 com o inventário, a sessão é encerrada na
 * mesma hora (ver `AuthService.deleteAccount`) e a tela seguinte vive FORA da
 * casca autenticada — nenhuma das duas pontas pode guardar o recibo, porque a
 * primeira é destruída na navegação e a segunda não tem como pedi-lo de volta:
 * a rota não existe mais para esse usuário.
 *
 * ⚠️ **Em memória, e não em `localStorage`.** Guardar o inventário de uma conta
 * apagada no navegador contradiria o que a pessoa acabou de pedir, e sobreviver
 * a um F5 não é propriedade desejável aqui — seria o recibo de uma conta que
 * não existe reaparecendo dias depois em outra sessão. A tela diz que ele
 * aparece uma vez só e oferece copiá-lo.
 */
@Injectable({ providedIn: 'root' })
export class AccountDeletionState {
  private readonly receiptSignal = signal<AccountDeletionReceipt | null>(null);

  readonly receipt = this.receiptSignal.asReadonly();

  set(receipt: AccountDeletionReceipt): void {
    this.receiptSignal.set(receipt);
  }

  clear(): void {
    this.receiptSignal.set(null);
  }
}
