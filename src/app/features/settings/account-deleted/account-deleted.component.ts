import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccountDeletionState } from '../../../state/account-deletion.state';
import { linhaQueFecha, linhasDoRecibo } from '../../../core/models/account-deletion';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { CardComponent } from '../../../shared/components/card.component';

/**
 * O RECIBO DA CONTA EXCLUÍDA — a última tela, e o único registro que sobra.
 *
 * ⚠️ **ELE É TELA, e não um toast.** A API devolve o inventário tabela por
 * tabela justamente porque não há lixeira, não há desfazer e o usuário já não
 * existe para perguntar depois: um aviso que some em cinco segundos entregaria
 * o único documento da operação mais destrutiva do app no formato mais
 * passageiro que a base tem. Aqui ele fica, e sai da tela quando a pessoa
 * decidir.
 *
 * ⚠️ **VIVE FORA DA CASCA AUTENTICADA, e é obrigatório que viva.** A sessão é
 * encerrada no instante da resposta (ver `AuthService.deleteAccount` para o que
 * foi medido), então não existe mais nenhuma tela logada onde este recibo
 * pudesse ficar. É também por isso que a rota não tem `authGuard`: exigir
 * sessão aqui seria exigir justamente o que acabou de deixar de existir.
 *
 * Quem guarda o recibo é o `AccountDeletionState`, em memória: ele é entregue
 * uma vez e não volta. A tela diz isso e oferece copiar.
 */
@Component({
  selector: 'app-account-deleted',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonDirective, CardComponent, RouterLink],
  templateUrl: './account-deleted.component.html',
  styleUrl: './account-deleted.component.scss',
})
export class AccountDeletedComponent {
  private readonly state = inject(AccountDeletionState);

  protected readonly recibo = this.state.receipt;

  protected readonly linhas = computed(() => {
    const recibo = this.recibo();
    return recibo ? linhasDoRecibo(recibo.deleted) : [];
  });

  /**
   * ⚠️ A linha que faz a coluna FECHAR com o total — ver `linhaQueFecha`. Sem
   * ela o recibo medido mostrava 22 nas linhas e 23 no total.
   */
  protected readonly fecha = computed(() => {
    const recibo = this.recibo();
    if (!recibo) return null;
    const soma = this.linhas().reduce((acc, l) => acc + l.linhas, 0);
    return linhaQueFecha(recibo.totalRows, soma);
  });

  protected readonly copiado = signal(false);

  /** `deletedAt` vem em ISO; sai em dia/mês/ano e hora local. */
  protected readonly quando = computed(() => {
    const iso = this.recibo()?.deletedAt;
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const dois = (n: number) => String(n).padStart(2, '0');
    return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()} às ${dois(d.getHours())}:${dois(d.getMinutes())}`;
  });

  /**
   * O recibo em texto, para quem quiser guardar.
   *
   * A base recusa `innerHTML` e `bypassSecurityTrust*`; isto é texto puro indo
   * para a área de transferência, montado das mesmas linhas que a tela mostra —
   * não de uma segunda formatação que poderia divergir do que está na tela.
   */
  protected readonly comoTexto = computed(() => {
    const recibo = this.recibo();
    if (!recibo) return '';
    const fecha = this.fecha();
    const linhas = [...this.linhas(), ...(fecha ? [fecha] : [])].map(
      (l) => `- ${l.rotulo}: ${l.linhas}`,
    );
    return [
      `Conta excluída da Aloca em ${this.quando()}`,
      `${recibo.user.name} · ${recibo.user.email}`,
      '',
      ...linhas,
      '',
      `Total: ${recibo.totalRows} linhas`,
    ].join('\n');
  });

  protected async copiar(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.comoTexto());
      this.copiado.set(true);
    } catch {
      // Sem permissão de área de transferência o texto continua na tela, que
      // é o que importa — e dizer "não deu para copiar" num recibo visível
      // seria alarme sobre coisa nenhuma.
      this.copiado.set(false);
    }
  }
}
