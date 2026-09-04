import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { User } from '../../core/models/auth.models';
import { AuthService } from '../../core/services/auth.service';
import { HealthService } from '../../core/services/health.service';
import { AuthState } from '../../state/auth.state';
import { ButtonDirective } from '../../shared/directives/button.directive';
import { CardComponent } from '../../shared/components/card.component';
import { MoneyComponent } from '../../shared/components/money.component';
import { AccountsService } from '../../core/services/accounts.service';
import { AssetsService } from '../../core/services/assets.service';
import { CategoriesService } from '../../core/services/categories.service';
import { CustodiansService } from '../../core/services/custodians.service';
import { IconTileComponent } from '../../shared/components/icon-tile.component';
import type { IconName } from '../../shared/components/icon.component';
import { accountTypeLabel, isCreditCard } from '../../core/models/account.models';

/**
 * Perfil, dentro de Ajustes.
 *
 * A tela é pequena porque a API é pequena aqui: a superfície de conta tem
 * cinco endpoints (register, login, refresh, logout e `GET /users/me`) e
 * nenhum de escrita sobre o usuário — conferido rota a rota em 18/08/2026,
 * inclusive as que não estão no Swagger (`PATCH /users/me`,
 * `/auth/change-password`, `/auth/sessions`, `DELETE /users/me`: todas 404).
 *
 * Por isso o perfil é leitura, e a tela diz isso em vez de mostrar campos
 * desabilitados — campo cinza sugere que um dia habilita sozinho. As
 * pendências correspondentes estão no CLAUDE.md.
 *
 * `emailVerifiedAt` fica de fora de propósito: não existe fluxo de
 * verificação na API, então rotular "não verificado" criaria uma pendência
 * imaginária que o usuário não tem como resolver.
 */
@Component({
  selector: 'app-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonDirective, CardComponent, IconTileComponent, MoneyComponent, RouterLink],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
})
export class SettingsComponent {
  protected readonly state = inject(AuthState);
  protected readonly accounts = inject(AccountsService);
  private readonly categories = inject(CategoriesService);
  private readonly custodians = inject(CustodiansService);
  private readonly assets = inject(AssetsService);

  /**
   * OS CADASTROS DE APOIO, com a contagem que o protótipo mostra.
   *
   * ⚠️ **A contagem sai de signal JÁ CARREGADO — nenhuma chamada nova.** As
   * quatro listas de raiz vivem em cache porque o cold start do Render torna
   * caro recarregá-las a cada navegação, e o `refreshOnWriteInterceptor` as
   * mantém frescas. Buscar aqui só para contar seria pagar a espera duas vezes
   * pela mesma resposta.
   *
   * ⚠️ **"3 sem uso" NÃO ENTROU, e é ficção da mesma classe do "Aloca+".**
   * O protótipo escreve "14 categorias · 3 sem uso", mas nada em `Category`,
   * `Asset` ou `Custodian` registra uso, e a API não devolve contagem de
   * lançamentos por categoria. O que existe é `archivedAt` — então a linha diz
   * quantas estão ARQUIVADAS, que é um fato, e não quantas estão sem uso, que
   * seria um palpite com cara de número.
   *
   * Enquanto a lista não carregou, `detalhe` é nulo e a linha não escreve
   * contagem nenhuma: "0 categorias" numa lista que ainda vai chegar é falso.
   */
  protected readonly cadastros = computed<
    { nome: string; rota: string; icone: IconName; detalhe: string | null }[]
  >(() => {
    const categorias = this.categories.categories();
    const arquivadas = this.categories.archived().length;
    const corretoras = this.custodians.custodians();
    const ativos = this.assets.assets();
    const plural = (n: number, um: string, muitos: string) => `${n} ${n === 1 ? um : muitos}`;
    return [
      {
        nome: 'Categorias',
        rota: '/ajustes/categorias',
        icone: 'list-dashes',
        detalhe: categorias.length
          ? plural(categorias.length, 'categoria', 'categorias') +
            (arquivadas > 0 ? ` · ${plural(arquivadas, 'arquivada', 'arquivadas')}` : '')
          : null,
      },
      {
        nome: 'Corretoras',
        rota: '/ajustes/corretoras',
        icone: 'trend-up',
        // Os NOMES, como no protótipo ("Clear, Rico"): com poucas corretoras
        // eles cabem e dizem mais que a contagem. Acima de três, a contagem.
        detalhe: corretoras.length
          ? corretoras.length <= 3
            ? corretoras.map((c) => c.name).join(', ')
            : plural(corretoras.length, 'corretora', 'corretoras')
          : null,
      },
      {
        nome: 'Ativos',
        rota: '/ajustes/ativos',
        icone: 'chart-bar',
        detalhe: ativos.length ? plural(ativos.length, 'cadastrado', 'cadastrados') : null,
      },
      /**
       * ⚠️ **A QUARTA LINHA NÃO É CADASTRO, É AÇÃO — e é assim no protótipo.**
       *
       * Ela leva para fora de Ajustes (`/investimentos/importar`), enquanto as
       * três acima abrem sub-páginas daqui. O que a justifica no mesmo card é
       * o que ela FAZ com os cadastros: a importação da B3 cria corretora e
       * ativo em lote, que são justamente duas das três listas de cima. Quem
       * vem cadastrar ativo à mão é quem devia saber que existe o atalho.
       *
       * ⚠️ **SEM `detalhe`, e a ausência é a regra da casa.** O protótipo
       * escreve "Último arquivo: 12 jul 2026"; a API não devolve data de
       * importação nenhuma, e inventá-la seria a mesma ficção do "3 sem uso" e
       * do "Aloca+ desde março de 2026". Linha sem contagem é honesta; linha
       * com contagem inventada não.
       */
      {
        nome: 'Importar da B3',
        rota: '/investimentos/importar',
        icone: 'arrow-up-right',
        detalhe: null,
      },
    ];
  });
  private readonly auth = inject(AuthService);
  private readonly healthService = inject(HealthService);

  protected readonly apiUrl = environment.apiUrl;

  /**
   * A LISTA DE CONTAS E CARTÕES NA ENTRADA DE AJUSTES.
   *
   * Ela responde "o que está cadastrado", que é a pergunta que traz alguém a
   * esta tela, e o caminho para ela era a aba Contas — dois toques e uma
   * tabela de sete colunas para conferir se o cartão existe.
   *
   * ⚠️ **CAIXA E CARTÃO NA MESMA LISTA, MAS NUNCA SOMADOS.** O protótipo punha
   * o cartão dentro de "Em conta", com saldo negativo, e ali seria erro: lá o
   * número é um total, e somar dívida a saldo responde "quanto eu tenho" com
   * a conta errada. Aqui não há total nenhum — é um índice de cadastro, cada
   * linha com o próprio número, e cartão vem depois de conta com rótulo
   * próprio. É a mesma separação de `GET /accounts/summary`, que mantém
   * `totalBalance` e `creditCardDebt` em campos distintos.
   *
   * Arquivada fica de fora: ela sai do consolidado, e listá-la aqui sem o
   * número faria parecer conta esquecida. Quem as administra é a aba Contas.
   */
  protected readonly cadastradas = computed(() => [
    ...this.accounts.cash(),
    ...this.accounts.cards(),
  ]);

  protected readonly temCadastro = computed(() => this.cadastradas().length > 0);

  protected readonly iniciais = computed(() => iniciaisDe(this.state.displayName()));

  protected readonly ehCartao = isCreditCard;
  protected readonly tipoLabel = accountTypeLabel;
  protected readonly profileError = signal(false);
  protected readonly health = signal<'checking' | 'up' | 'down'>('checking');
  protected readonly uptime = signal('');

  constructor() {
    this.loadProfile();
    this.checkHealth();
    /**
     * `ensureLoaded` e não `list`: a lista de contas é um signal compartilhado
     * e o cold start do Render torna caro rebuscá-la a cada navegação. Se
     * outra tela já a carregou, aqui não sai chamada nenhuma — e depois de
     * qualquer escrita quem recarrega é o `refreshOnWriteInterceptor`, não
     * esta tela.
     */
    this.accounts.ensureLoaded();
    // Idempotente: carrega UMA vez por sessão e depois serve do signal, com o
    // `refreshOnWriteInterceptor` mantendo fresco. Sem isto a contagem ficaria
    // vazia para quem cai direto em /ajustes sem ter visitado as sub-páginas —
    // que é o caminho normal, já que a engrenagem leva para cá.
    this.categories.ensureLoaded();
    this.custodians.ensureLoaded();
    this.assets.ensureLoaded();
  }

  protected loadProfile(): void {
    this.profileError.set(false);
    this.auth.loadProfile().subscribe({ error: () => this.profileError.set(true) });
  }

  protected checkHealth(): void {
    this.health.set('checking');
    this.uptime.set('');
    this.healthService.check().subscribe({
      next: (result) => {
        this.health.set('up');
        this.uptime.set(formatUptime(result.uptimeSeconds));
      },
      error: () => this.health.set('down'),
    });
  }

  protected logout(): void {
    this.auth.logout();
  }

  /** `createdAt` vem em ISO; a data sai sem reinterpretar fuso. */
  protected memberSince(user: User): string {
    if (!user.createdAt) return '';
    const [year, month, day] = user.createdAt.slice(0, 10).split('-');
    return `${day}/${month}/${year}`;
  }
}

/** Tempo de pé em linguagem humana — segundos, não dinheiro. */
export function formatUptime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '';
  if (seconds < 60) return `${Math.floor(seconds)} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  return `${Math.floor(hours / 24)} dias`;
}

/**
 * As iniciais do nome, para o disco de identidade.
 *
 * ⚠️ **NÃO É AVATAR.** O protótipo desenhava um retrato; a API não tem imagem
 * de usuário e `PATCH /users/me` aceita só `name` e `timezone`. O disco é
 * derivado do nome que já está na tela — nada de novo é pedido a ninguém.
 *
 * Duas letras no máximo, primeira e última palavra: "Lucas Barcelar" vira LB,
 * "Mago" vira M. Nome vazio devolve string vazia, e aí o disco não é
 * renderizado — um círculo com nada dentro parece imagem que não carregou.
 */
export function iniciaisDe(nome: string | null | undefined): string {
  const partes = (nome ?? '').trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return '';
  const primeira = partes[0][0] ?? '';
  const ultima = partes.length > 1 ? (partes[partes.length - 1][0] ?? '') : '';
  return (primeira + ultima).toUpperCase();
}
