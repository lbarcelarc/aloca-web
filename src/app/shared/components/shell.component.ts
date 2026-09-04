import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { AuthState } from '../../state/auth.state';
import { QuickAddState } from '../../state/quick-add.state';
import { ButtonDirective } from '../directives/button.directive';
import { ToastHostComponent } from './toast-host.component';
import { UpdateBannerComponent } from './update-banner.component';
import { BrandLogoComponent } from './brand-logo.component';
import { IconComponent, type IconName } from './icon.component';

/**
 * O lançamento rápido só faz sentido onde lançar é a ação óbvia. Fora daqui,
 * cada tela já tem a própria ação principal no cabeçalho.
 */
function quickAddApplies(url: string): boolean {
  const path = url.split('?')[0];
  return path === '/inicio' || path === '/lancamentos';
}

/** Um destino da navegação, na barra do cabeçalho e na inferior. */
interface NavItem {
  path: string;
  label: string;
  /**
   * O GLIFO DA BARRA INFERIOR — e só dela.
   *
   * ⚠️ ELE É DECORAÇÃO, como todo ícone deste app: o rótulo continua escrito
   * embaixo, e o `aria-label` do link continua carregando o nome inteiro. O
   * ícone entra porque, num alvo de 56px com rótulo de 9,5px, a forma é o que
   * se reconhece de relance — não porque o texto não bastasse.
   *
   * A barra do CABEÇALHO não leva ícone: lá o rótulo tem a largura que
   * precisa, e um glifo ao lado repetiria a palavra a 2px dela.
   */
  icon: IconName;
  /**
   * Rótulo da BARRA INFERIOR, quando o inteiro não cabe em cinco colunas.
   *
   * Medido com a Archivo real a 13px, peso 600 (o do item ativo, que é o pior
   * caso), contra a largura útil de uma coluna (tela ÷ 5 menos os 8px de
   * acolchoamento de cada lado):
   *
   *   "Lançamentos"   81,5px      "Investimentos" 84,8px
   *   útil a 320px    48,0px      útil a 375px    59,0px
   *
   * ⚠️ **O ESTOURO É ANTERIOR À QUINTA COLUNA.** Com quatro colunas a 375px a
   * útil era 77,8px, e os dois já não cabiam. Como `flex: 1` não encolhe
   * abaixo do conteúdo e os rótulos são palavra única (não quebram), a barra
   * é que ficava mais larga que a tela.
   *
   * Abreviatura, e não outra palavra: "Carteira" no lugar de "Investimentos"
   * daria um segundo nome ao mesmo destino, e a tela de destino diz o
   * primeiro. O nome ACESSÍVEL continua inteiro — ver o `aria-label` no
   * template —, então quem usa leitor de tela ouve "Investimentos".
   *
   * Conjunto final a 13px: Início 32,7 · Lanç. 33,2 · Faturas 45,3 ·
   * Invest. 40,4 · Fiscal 35,8. O pior caso é "Faturas", com 2,7px de folga
   * a 320px e 13,7px a 375px.
   */
  short?: string;
  /** Início e Faturas: as demais ficam marcadas também nas sub-rotas. */
  exact?: boolean;
}

/**
 * QUAL DESTINO ESTÁ MARCADO — e por que isto não é `routerLinkActive`.
 *
 * `/lancamentos/faturas` é FILHO de `/lancamentos` na árvore de rotas, mas é
 * um destino IRMÃO na navegação. Com `routerLinkActive` os dois acendiam
 * juntos: a diretiva casa por prefixo e não sabe excluir um ramo. Dois itens
 * marcados ao mesmo tempo não é enfeite — é a barra dizendo que você está em
 * dois lugares.
 *
 * Trocar a rota de lugar resolveria e sai caro: a URL é superfície do produto
 * e `/lancamentos/faturas` já está publicada.
 *
 * Então o predicado é explícito: um item `exact` casa só o caminho dele; um
 * item não-`exact` casa o próprio caminho e os descendentes, MENOS os que são
 * destino por conta própria. É por isso que `outros` entra — sem ele,
 * "Lançamentos" acenderia dentro de Faturas.
 */
/**
 * ⚠️ A ASSINATURA PEDE MENOS QUE `NavItem`, e é de propósito: o predicado lê
 * `path` e `exact`, e mais nada. Tipá-lo com o item inteiro obrigaria toda
 * fixture de teste a inventar rótulo e GLIFO para exercitar uma regra de
 * ROTA — e fixture que carrega campo irrelevante é fixture que envelhece a
 * cada campo novo do item.
 */
type Rota = Pick<NavItem, 'path'> & Partial<Pick<NavItem, 'exact'>>;

export function navAtivo(item: Rota, url: string, outros: readonly Rota[]): boolean {
  const path = url.split('?')[0].split('#')[0];
  if (item.exact) return path === item.path;
  if (path !== item.path && !path.startsWith(`${item.path}/`)) return false;
  return !outros.some(
    (outro) =>
      outro !== item &&
      outro.path !== item.path &&
      outro.path.startsWith(`${item.path}/`) &&
      (path === outro.path || path.startsWith(`${outro.path}/`)),
  );
}

/**
 * Casca das rotas autenticadas.
 *
 * A navegação tem quatro destinos, e a lista é a arquitetura de informação do
 * produto: Início (quanto eu tenho), Lançamentos (o que entra e sai),
 * Investimentos (onde o dinheiro está) e Fiscal (quanto devo).
 *
 * Ajustes NÃO está aqui — perfil e os cadastros de apoio moram na engrenagem
 * do cabeçalho. Ninguém abre o app para gerenciar corretora, e enquanto isso
 * era item de menu, disputava atenção com as telas de uso diário.
 *
 * A MESMA LISTA SERVE AS DUAS FORMAS: lateral fixa a partir de 900px, barra
 * inferior abaixo disso. A gaveta que existia no mobile saiu junto — com
 * quatro destinos sempre visíveis, o botão ☰, o véu, o `inert` e a armadilha
 * de foco deixaram de ter função. Menos código e um toque a menos para
 * chegar em qualquer lugar.
 */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    ButtonDirective,
    ToastHostComponent,
    UpdateBannerComponent,
    BrandLogoComponent,
    IconComponent,
  ],
})
export class ShellComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly state = inject(AuthState);
  protected readonly theme = inject(ThemeService);

  /**
   * Cinco destinos, sem agrupamento. Os grupos ("Dia a dia", "Investimentos",
   * "Planejamento", "Impostos") existiam para dar ordem a nove itens; com
   * poucos, o rótulo do grupo passou a repetir o do item — "Investimentos"
   * dentro de "Investimentos" — e virou ruído.
   *
   * **FATURAS SUBIU A DESTINO** e é o quinto. Ela era aba de Lançamentos, e a
   * promoção tem uma razão de conteúdo: as abas de Lançamentos são visões do
   * MESMO recorte de mês, e Faturas não usa o mês — ela é o cartão inteiro,
   * com meses próprios. Aba que não obedece ao recorte da barra de abas
   * promete um filtro que não existe.
   *
   * ⚠️ **AJUSTES NÃO É DESTINO, e a recusa é da mesma família.** O protótipo o
   * punha como sexta aba; ele é CADASTRO, não assunto, e a barra inferior é
   * onde se escolhe o que olhar. Ele continua na engrenagem do cabeçalho — e
   * seis colunas numa barra de telefone levariam o rótulo a 9,5px e o alvo a
   * ~40px, abaixo dos 44px que a regra pede.
   *
   * Só a Início é `exact`: as outras precisam continuar marcadas nas
   * sub-rotas (o ledger dentro de Investimentos, o orçamento dentro de
   * Lançamentos), senão o menu apaga a origem justamente quando se está
   * fundo dentro dela.
   *
   * ⚠️ Faturas VEM ANTES de Investimentos porque é dinheiro do dia a dia,
   * vizinha de Lançamentos. E ela é `exact` por um motivo estrutural: o
   * caminho dela é filho de `/lancamentos`, então sem `exact` os DOIS itens
   * ficariam marcados ao mesmo tempo.
   */
  protected readonly items: NavItem[] = [
    { path: '/inicio', label: 'Início', icon: 'house', exact: true },
    { path: '/lancamentos', label: 'Lançamentos', short: 'Lanç.', icon: 'list-dashes' },
    { path: '/lancamentos/faturas', label: 'Faturas', icon: 'credit-card', exact: true },
    { path: '/investimentos', label: 'Investimentos', short: 'Invest.', icon: 'trend-up' },
    { path: '/fiscal', label: 'Fiscal', icon: 'receipt' },
  ];

  /**
   * AS INICIAIS DO AVATAR, no canto do cabeçalho.
   *
   * ⚠️ ELAS SÃO DECORAÇÃO, e o nome por extenso continua ao lado (ver
   * `.user`, que só some abaixo de 480px). Um avatar que fosse a ÚNICA
   * identificação obrigaria a decorar duas letras para saber em qual conta se
   * está — e no vazio ele não desenha nada em vez de desenhar um círculo com
   * uma letra inventada.
   *
   * Duas letras no máximo, e elas saem de PALAVRAS: "Lucas Barcelar" dá LB,
   * "Lucas" dá L — iniciais tiradas de CARACTERES cortariam "13º" em dois.
   *
   * ⚠️ NÃO É O MESMO PREDICADO DA SIGLA DE CATEGORIA, embora a razão seja a
   * mesma. Este filtra só por `palavra.length > 1`; o de
   * `transactions.component.ts` filtra também por começar com
   * `\p{Alphabetic}` e por NÃO começar com `º°ª` — as duas condições que
   * nasceram do "13º e férias" saindo como "ºE" na passada de 02/09/2026.
   * Aqui elas não foram portadas, e nome de pessoa quase nunca traz ordinal,
   * mas quem ler isto não deve concluir que o caso está coberto.
   *
   * ⚠️ E existe uma TERCEIRA implementação da mesma regra: `iniciaisDe`, em
   * `features/settings/settings.component.ts`, que não filtra por tamanho de
   * palavra nem guarda ordinal. Três predicados, já divergentes entre si.
   */
  protected readonly initials = computed(() => {
    const palavras = this.state
      .displayName()
      .trim()
      .split(/\s+/)
      .filter((p) => p.length > 1);
    if (palavras.length === 0) return '';
    const primeira = palavras[0][0];
    const ultima = palavras.length > 1 ? palavras[palavras.length - 1][0] : '';
    return (primeira + ultima).toUpperCase();
  });

  /**
   * Onde o botão flutuante de lançamento rápido aparece: só na Início e em
   * Lançamentos, e só no mobile (o corte é do CSS).
   *
   * Não é em toda tela de propósito. Em Investimentos o "Adicionar
   * investimento" já mora no cabeçalho da casca, e dois flutuantes
   * disputando o mesmo canto viram ruído; no Fiscal e em Ajustes não existe
   * ação de lançar.
   */
  private readonly quickAdd = inject(QuickAddState);

  /**
   * A rota diz ONDE o botão cabe; a tela diz se ele SOBRA ali agora. As duas
   * condições, e não só a primeira — ver `QuickAddState`.
   */
  protected readonly showQuickAdd = computed(
    () => this.quickAddRoute() && !this.quickAdd.isSuppressed(),
  );

  /**
   * A URL corrente. Alimenta o marcador da navegação, que é calculado aqui e
   * não pela diretiva — ver `navAtivo`.
   */
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected ativo(item: NavItem): boolean {
    return navAtivo(item, this.url(), this.items);
  }

  private readonly quickAddRoute = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => quickAddApplies(event.urlAfterRedirects)),
    ),
    { initialValue: quickAddApplies(this.router.url) },
  );

  protected logout(): void {
    this.auth.logout();
  }
}
