import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { parseApiError } from '../../core/http/api-errors';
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
import { FieldErrorsComponent } from '../../shared/components/field-errors.component';
import { ModalComponent } from '../../shared/components/modal.component';
import { ControlA11yDirective } from '../../shared/a11y/control-a11y.directive';
import { FormA11yDirective } from '../../shared/a11y/form-a11y.directive';
import { ToastService } from '../../core/services/toast.service';
import type { IconName } from '../../shared/components/icon.component';
import { accountTypeLabel, isCreditCard } from '../../core/models/account.models';
import { TABELAS_DA_EXCLUSAO } from '../../core/models/account-deletion';

/**
 * Ajustes — a home do destino, com perfil, cadastros, contas, sessão e sobre.
 *
 * ⚠️ **O PERFIL DEIXOU DE SER SÓ LEITURA em 10/09/2026**, e o que mudou foi a
 * API, não a decisão: em 18/08/2026 `PATCH /users/me` e
 * `POST /auth/change-password` respondiam 404, e a tela dizia isso em vez de
 * mostrar campo desabilitado. As duas existem — probadas rota a rota contra a
 * API rodando sobre Postgres em container, não deduzidas do Swagger, que nem
 * as documenta.
 *
 * O que a medição fixou, e que o desenho desta tela depende:
 *
 * - **`PATCH /users/me` aceita `name` e `timezone`, e mais nada.**
 *   `baseCurrency` e `email` respondem 400 `property … should not exist`.
 *   Corpo vazio responde 400. O fuso é aceito e NÃO é oferecido: nada no
 *   sistema o lê.
 * - **A troca de senha revoga TODOS os refresh tokens** e devolve um par
 *   novo para quem chamou. Com duas sessões abertas, a segunda passou a tomar
 *   401 no refresh na hora. É o único jeito de encerrar as outras sessões que
 *   existe hoje: `GET /auth/sessions` e `POST /auth/logout-all` seguem 404.
 * - **`POST /auth/forgot-password` segue 404**, e a API declara não ter
 *   infraestrutura de e-mail. Senha perdida não tem caminho de volta — é isso
 *   que paga o terceiro campo do diálogo, que a API não pede.
 *
 * `emailVerifiedAt` continua de fora de propósito: a coluna existe no schema e
 * rota nenhuma a escreve — não é fluxo desligado, é coluna morta. Rotular
 * "não verificado" criaria uma pendência que o usuário não tem como resolver.
 *
 * `DELETE /users/me` também passou a existir (exige a senha atual e o e-mail
 * digitado, e devolve o inventário do que apagou) e NÃO tem tela: excluir a
 * conta é a ação mais destrutiva do app e merece rodada própria. Está
 * declarado no CLAUDE.md como pendência de tela, não mais de backend.
 */
@Component({
  selector: 'app-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonDirective,
    CardComponent,
    ControlA11yDirective,
    FieldErrorsComponent,
    FormA11yDirective,
    IconTileComponent,
    ModalComponent,
    MoneyComponent,
    ReactiveFormsModule,
    RouterLink,
  ],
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
  private readonly router = inject(Router);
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

  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  /**
   * ⚠️ **UM CAMPO SÓ, e a limitação é da API, medida.** Ver o docblock da
   * classe: `email` e `baseCurrency` são recusados com 400, e o `timezone`,
   * que passaria, não é oferecido porque nada o lê.
   *
   * O mínimo de 2 é o do DTO — o mesmo número dos dois lados, para o 400 não
   * ser a primeira notícia de uma regra que a tela já sabia.
   */
  protected readonly perfilForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
  });

  /**
   * ⚠️ **O TERCEIRO CAMPO NÃO É DA API, e é o mais importante dos três.**
   * `POST /auth/forgot-password` responde 404 e não há infraestrutura de
   * e-mail no projeto: uma senha nova digitada errada não tem recuperação por
   * caminho nenhum. A confirmação é o que impede um erro de digitação de
   * custar a conta, e por isso ela é validação de TELA, sem ida ao servidor.
   *
   * 8 e 72 são os limites do DTO, medidos: 72 é o teto do bcrypt.
   */
  protected readonly senhaForm = this.fb.nonNullable.group({
    currentPassword: ['', [Validators.required]],
    newPassword: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
    confirmPassword: ['', [Validators.required]],
  });

  /**
   * ⚠️ **AS DUAS PROVAS SÃO DA API, e a de e-mail é conferida ANTES também.**
   * A API recusa com 400 quando a confirmação não bate — essa continua sendo a
   * garantia. A conferência local existe para o erro de digitação não gastar
   * uma ida ao servidor num diálogo em que a próxima tentativa apaga tudo.
   */
  protected readonly exclusaoForm = this.fb.nonNullable.group({
    currentPassword: ['', [Validators.required]],
    confirmation: ['', [Validators.required]],
  });

  protected readonly editandoPerfil = signal(false);
  protected readonly trocandoSenha = signal(false);
  protected readonly salvando = signal(false);
  protected readonly excluindoConta = signal(false);
  protected readonly perfilError = signal(parseApiError(null));
  protected readonly exclusaoError = signal(parseApiError(null));
  protected readonly senhaError = signal(parseApiError(null));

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

  protected abrirPerfil(): void {
    this.perfilForm.reset({ name: this.state.user()?.name ?? '' });
    this.perfilError.set(parseApiError(null));
    this.editandoPerfil.set(true);
  }

  protected fecharPerfil(): void {
    this.editandoPerfil.set(false);
  }

  protected salvarPerfil(): void {
    this.perfilForm.markAllAsTouched();
    if (this.perfilForm.invalid || this.salvando()) return;

    const { name } = this.perfilForm.getRawValue();
    this.salvando.set(true);
    this.auth.updateProfile({ name: name.trim() }).subscribe({
      next: () => {
        this.salvando.set(false);
        this.fecharPerfil();
        this.toast.show('Nome atualizado.', 'positive');
      },
      error: (error: unknown) => {
        this.salvando.set(false);
        this.perfilError.set(parseApiError(error, ['name']));
      },
    });
  }

  protected abrirSenha(): void {
    this.senhaForm.reset({ currentPassword: '', newPassword: '', confirmPassword: '' });
    this.senhaError.set(parseApiError(null));
    this.trocandoSenha.set(true);
  }

  protected fecharSenha(): void {
    this.trocandoSenha.set(false);
  }

  /**
   * A conferência das duas digitações. Comparação direta e não um validador de
   * grupo porque o erro precisa aparecer no SEGUNDO campo — num validador de
   * grupo ele fica no formulário, longe de onde se digitou.
   */
  protected naoConfere(): boolean {
    const { newPassword, confirmPassword } = this.senhaForm.getRawValue();
    return confirmPassword.length > 0 && newPassword !== confirmPassword;
  }

  protected salvarSenha(): void {
    this.senhaForm.markAllAsTouched();
    if (this.senhaForm.invalid || this.naoConfere() || this.salvando()) return;

    const { currentPassword, newPassword } = this.senhaForm.getRawValue();
    this.salvando.set(true);
    this.auth.changePassword({ currentPassword, newPassword }).subscribe({
      next: () => {
        this.salvando.set(false);
        this.fecharSenha();
        // O que a pessoa não tem como ver sozinha: o efeito nos OUTROS
        // aparelhos. Que esta sessão continua de pé é visível — a tela não
        // caiu no login.
        this.toast.show('Senha alterada. As outras sessões foram encerradas.', 'positive');
      },
      error: (error: unknown) => {
        this.salvando.set(false);
        this.senhaError.set(this.descreveErroDeSenha(error));
      },
    });
  }

  /**
   * ⚠️ **O 401 É DO CAMPO, não do formulário — e quem decide é o STATUS.**
   *
   * `parseApiError` manda para o balde geral toda mensagem que não começa com
   * o nome de um campo conhecido, e a da senha errada é uma frase em português
   * ("Senha atual incorreta"): ela cairia no alto do diálogo, longe do campo
   * que a causou. Aqui só o 401 é reclassificado, e a mensagem exibida é a que
   * a API mandou — classificar pelo TEXTO seria o acoplamento por redação que
   * esta base já viu se realizar quando a frase do backfill sumiu da API.
   *
   * Um 401 de token expirado não chega aqui: o interceptor renova e repete
   * antes, e só o segundo 401 propaga.
   */
  private descreveErroDeSenha(error: unknown) {
    const parsed = parseApiError(error, ['currentPassword', 'newPassword']);
    if (error instanceof HttpErrorResponse && error.status === 401 && parsed.general.length) {
      return { fields: { currentPassword: parsed.general }, general: [] };
    }
    return parsed;
  }

  protected readonly emailDaConta = computed(() => this.state.user()?.email ?? '');

  /**
   * A CONTAGEM QUE DÁ PARA AFIRMAR — as quatro listas de raiz, inteiras.
   *
   * ⚠️ **Conta ARQUIVADA entra.** A exclusão apaga tudo, e os signals destas
   * listas são filtrados por `archivedAt` nas telas: usar `active()` aqui faria
   * o número dizer MENOS do que vai sair, que é o erro mais caro possível numa
   * confirmação irreversível. Por isso `abrirExclusao` recarrega as quatro com
   * `includeArchived` antes de mostrar o diálogo.
   *
   * ⚠️ **E é só isto: não existe total.** As outras oito tabelas o front não
   * consegue contar — `GET /budgets` exige mês, não há rota de lote de
   * importação, e contar lançamentos e operações exigiria baixar listas
   * inteiras que crescem sem limite. Somar o que se sabe e chamar de total
   * seria o número parcial com cara de completo que esta base recusa em todo
   * lugar; aqui ele subestimaria o estrago. O conserto certo é uma rota de
   * preview na API — declarado no CLAUDE.md.
   */
  protected readonly contagemConhecida = computed(() => {
    const linhas = [
      { rotulo: 'contas e cartões', linhas: this.accounts.accounts().length },
      { rotulo: 'categorias', linhas: this.categories.categories().length },
      { rotulo: 'corretoras', linhas: this.custodians.custodians().length },
      { rotulo: 'ativos', linhas: this.assets.assets().length },
    ];
    // ⚠️ O campo se chama `linhas`, e não `total`: a varredura de decimal cru
    // acusou `{{ item.total }}` — com razão, porque "total" é radical de
    // dinheiro nesta base. Isto é CONTAGEM de linhas, e o nome certo não
    // precisa de isenção. Ver "Varredura de decimal cru na tela".
    return linhas.filter((l) => l.linhas > 0);
  });

  /**
   * O resto, pelo NOME e sem número, na ordem do mapa que o recibo usa.
   *
   * ⚠️ **`sessões abertas` fica de fora desta frase.** Ela está no recibo
   * porque é uma linha de tabela que saiu, mas não é dado da pessoa — anunciar
   * que a exclusão apaga sessões, ao lado de lançamentos e carteira, daria a
   * uma consequência técnica o mesmo peso do que ela veio destruir.
   */
  protected readonly semContagem = computed(() => {
    const contados = new Set(['accounts', 'categories', 'custodians', 'assets', 'refresh_tokens']);
    const nomes = TABELAS_DA_EXCLUSAO.filter((t) => !contados.has(t.chave)).map((t) => t.rotulo);
    return listaEmProsa(nomes);
  });

  protected emailNaoConfere(): boolean {
    const digitado = this.exclusaoForm.getRawValue().confirmation.trim();
    if (!digitado) return false;
    // A API compara sem diferenciar maiúsculas — a tela faz igual, senão
    // recusaria aqui o que o servidor aceitaria.
    return digitado.toLowerCase() !== this.emailDaConta().toLowerCase();
  }

  protected abrirExclusao(): void {
    this.exclusaoForm.reset({ currentPassword: '', confirmation: '' });
    this.exclusaoError.set(parseApiError(null));
    // Ver `contagemConhecida`: sem o arquivado, o número diria menos do que sai.
    this.accounts.list(true).subscribe({ error: () => undefined });
    this.categories.list(true).subscribe({ error: () => undefined });
    this.excluindoConta.set(true);
  }

  protected fecharExclusao(): void {
    this.excluindoConta.set(false);
  }

  protected excluirConta(): void {
    this.exclusaoForm.markAllAsTouched();
    if (this.exclusaoForm.invalid || this.emailNaoConfere() || this.salvando()) return;

    const { currentPassword, confirmation } = this.exclusaoForm.getRawValue();
    this.salvando.set(true);
    this.auth.deleteAccount({ currentPassword, confirmation: confirmation.trim() }).subscribe({
      next: () => {
        // A sessão já morreu dentro do serviço. Nada de toast: o recibo é a
        // tela seguinte, e é o único registro que sobra.
        this.salvando.set(false);
        this.excluindoConta.set(false);
        void this.router.navigate(['/conta-excluida']);
      },
      error: (error: unknown) => {
        this.salvando.set(false);
        this.exclusaoError.set(this.descreveErroDeExclusao(error));
      },
    });
  }

  /**
   * O 401 aqui é a senha, como na troca de senha, e pelo mesmo motivo: o
   * interceptor já renovou e repetiu antes de o erro chegar, então um 401 que
   * sobrou é recusa de credencial, não sessão expirada. O 400 da confirmação a
   * API já manda com a frase inteira, e ela vai para o campo do e-mail.
   */
  private descreveErroDeExclusao(error: unknown) {
    const parsed = parseApiError(error, ['currentPassword', 'confirmation']);
    if (!(error instanceof HttpErrorResponse) || !parsed.general.length) return parsed;
    if (error.status === 401) return { fields: { currentPassword: parsed.general }, general: [] };
    if (error.status === 400) return { fields: { confirmation: parsed.general }, general: [] };
    return parsed;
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

/**
 * Lista em prosa com "e" antes do último — "a, b e c".
 *
 * ⚠️ **Vírgula dentro do item quebraria a contagem de quem lê**, e é regra
 * registrada desta base: numa lista escrita em prosa o separador não pode
 * aparecer DENTRO do item. Nenhum rótulo de `TABELAS_DA_EXCLUSAO` tem vírgula,
 * e há teste que exige que continue assim.
 */
export function listaEmProsa(itens: readonly string[]): string {
  if (itens.length === 0) return '';
  if (itens.length === 1) return itens[0];
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}
