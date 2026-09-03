import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ColdStartNoticeComponent } from '../../shared/components/cold-start-notice.component';
import { safeMonth } from '../../shared/format/month';

/**
 * Casca da feature: telas irmãs de transações, orçamento e categorias, como no
 * portfolio — cada uma linkável, sobrevive a F5 e vira um chunk próprio.
 *
 * A diferença é o mês: transações e orçamento são duas visões do **mesmo** mês,
 * então ele é estado da feature e não da tela. Fica em `?month=YYYY-MM` (a
 * query string é global na rota) e os links da sub-navegação o carregam, de
 * modo que trocar de aba não perde o mês em que o usuário estava. Categorias
 * não usa o mês, mas também o preserva para a volta.
 */
@Component({
  selector: 'app-cash-flow-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ColdStartNoticeComponent],
  templateUrl: './cash-flow-layout.component.html',
  styleUrl: './cash-flow-layout.component.scss',
})
export class CashFlowLayoutComponent {
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap);
  protected readonly month = computed(() => safeMonth(this.params()?.get('month')));

  /**
   * ⚠️ **`{ exact: true }` COMPARA A QUERY STRING TAMBÉM, e era isso que
   * deixava a primeira aba sem marcação.**
   *
   * O link carrega `?month=` de propósito (ver o comentário do template), e
   * `exact: true` é açúcar para comparar caminho E query string de forma
   * exata. Ao cair em `/lancamentos` sem `?month` — que é o caminho normal,
   * vindo da barra do cabeçalho —, o link não casava e NENHUMA das três abas
   * ficava marcada. Achado em 03/09/2026, ao trocar o sublinhado pela
   * cápsula: com o sublinhado a ausência passava por discrição.
   *
   * O que se quer é caminho exato (senão "Lançamentos" acenderia dentro de
   * Faturas e de Orçamento, que são filhos dela) com a query IGNORADA — o mês
   * escolhido não muda em que aba se está.
   */
  protected readonly opcoesExatas = {
    paths: 'exact',
    queryParams: 'ignored',
    fragment: 'ignored',
    matrixParams: 'ignored',
  } as const;

  /**
   * As outras duas abas têm o MESMO problema por outra porta: o padrão de
   * `queryParams` é `'subset'`, e o `?month` do link não é subconjunto de uma
   * URL que não tem query nenhuma. O caminho segue em `subset` porque elas
   * podem ganhar sub-rotas; só a query sai da conta.
   */
  protected readonly opcoesDeRamo = {
    paths: 'subset',
    queryParams: 'ignored',
    fragment: 'ignored',
    matrixParams: 'ignored',
  } as const;
}
