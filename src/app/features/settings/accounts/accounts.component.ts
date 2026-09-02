import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { parseApiError } from '../../../core/http/api-errors';
import {
  ACCOUNT_TYPES,
  Account,
  AccountEntity,
  AccountUpdateResult,
  AccountType,
  accountTypeLabel,
} from '../../../core/models/account.models';
import { AccountsService } from '../../../core/services/accounts.service';
import { CardComponent } from '../../../shared/components/card.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state.component';
import { FieldErrorsComponent } from '../../../shared/components/field-errors.component';
import { ModalComponent } from '../../../shared/components/modal.component';
import { RouterLink } from '@angular/router';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { DataTableDirective } from '../../../shared/directives/data-table.directive';
import { DecimalMaskDirective } from '../../../shared/directives/decimal-mask.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import {
  decimalValidator,
  toApiDecimal,
  toDisplayDecimal,
} from '../../../shared/format/decimal-input';
import { absDecimalText } from '../../../shared/format/decimal-format';
import { fullDate } from '../../../shared/format/month';
import { ControlA11yDirective } from '../../../shared/a11y/control-a11y.directive';
import { FormA11yDirective } from '../../../shared/a11y/form-a11y.directive';

/** Hoje, em `YYYY-MM-DD` — o `initialDate` normal é o dia do cadastro. */
function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Contas de caixa: onde o dinheiro está.
 *
 * O SALDO INICIAL É O ÚNICO VALOR DE CAIXA QUE O SISTEMA NÃO DERIVA. Todo o
 * resto do saldo vem dos lançamentos pagos. Por isso ele deixa de ser
 * editável assim que a conta recebe o primeiro lançamento: reescrevê-lo
 * deslocaria o saldo atual inteiro sem deixar rastro, e a API responde 409
 * dizendo exatamente isso. A tela não esconde os campos — ela explica.
 */
@Component({
  selector: 'app-accounts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ControlA11yDirective,
    FormA11yDirective,
    ReactiveFormsModule,
    ModalComponent,
    RouterLink,
    FieldErrorsComponent,
    CardComponent,
    EmptyStateComponent,
    ButtonDirective,
    DataTableDirective,
    DecimalMaskDirective,
    MoneyPipe,
  ],
  templateUrl: './accounts.component.html',
  styleUrl: './accounts.component.scss',
})
export class AccountsComponent {
  protected readonly service = inject(AccountsService);

  protected readonly types = ACCOUNT_TYPES;
  protected readonly typeLabel = accountTypeLabel;

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required]],
    type: ['CHECKING' as AccountType, [Validators.required]],
    initialBalance: ['', [Validators.required, decimalValidator]],
    initialDate: [today(), [Validators.required]],
    /**
     * Só em cartão. A API exige os dois no `CREDIT_CARD` e RECUSA os dois em
     * conta de caixa — 400 nos dois sentidos —, então eles entram e saem do
     * payload conforme o tipo, em vez de irem sempre e serem ignorados.
     */
    closingDay: [1],
    dueDay: [1],
    /**
     * OPCIONAL, e opcional para sempre. Vazio significa "não cadastrado",
     * que é estado legítimo: o cartão funciona inteiro sem limite, só não
     * tem a barra de uso. Sem `Validators.required` de propósito — e o
     * `decimalValidator` só reclama de texto que não é número, nunca da
     * ausência.
     */
    creditLimit: ['', [decimalValidator]],
  });

  /**
   * O formulário está descrevendo um cartão? Decide campos E payload.
   *
   * `toSignal` do `valueChanges`, nunca `computed` sobre o controle. É a mesma
   * armadilha que o formulário de lançamento já documenta: `FormControl` não é
   * signal, então um `computed` que lê `.value` calcula UMA vez — no estado
   * inicial, "Conta corrente" — e não recalcula nunca mais.
   *
   * O estrago aqui era total, e silencioso nos dois lados: escolher "Cartão de
   * crédito" não revelava os campos de fechamento e vencimento (o bloco do
   * template existe, mas a condição era eternamente falsa) e, como o payload
   * usa o mesmo sinal, os dois dias também não iam na requisição. A API
   * recusava com 400 dizendo que cartão exige `closingDay` e `dueDay` — campos
   * que a tela não tinha como oferecer. Na prática, era IMPOSSÍVEL criar um
   * cartão pelo app, e com isso faturas, compra parcelada e estorno ficavam
   * inalcançáveis.
   */
  private readonly chosenType = toSignal(this.form.controls.type.valueChanges, {
    initialValue: this.form.controls.type.value,
  });
  protected readonly formIsCard = computed(() => this.chosenType() === 'CREDIT_CARD');

  /** Aviso de mudança da regra de fechamento, devolvido pelo PATCH. */
  protected readonly ruleWarning = signal('');

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly loadError = signal('');
  protected readonly editing = signal<Account | null>(null);
  protected readonly creating = signal(false);
  protected readonly confirming = signal<Account | null>(null);
  protected readonly formError = signal(parseApiError(null));
  /** Recusa da API ao excluir conta com histórico; o modal passa a oferecer arquivar. */
  protected readonly blocked = signal('');

  protected readonly active = this.service.active;
  protected readonly cash = this.service.cash;
  protected readonly cards = this.service.cards;
  protected readonly archived = this.service.archived;

  protected readonly open = computed(() => this.creating() || !!this.editing());

  constructor() {
    // Esta é a única tela que pede as arquivadas: é aqui que se desarquiva.
    this.service.list(true).subscribe({
      next: () => this.loading.set(false),
      error: () => {
        this.loading.set(false);
        this.loadError.set('Não foi possível carregar as contas.');
      },
    });
  }

  protected openCreate(): void {
    this.form.reset({
      name: '',
      type: 'CHECKING',
      initialBalance: '',
      initialDate: today(),
      closingDay: 1,
      dueDay: 1,
      creditLimit: '',
    });
    this.form.controls.initialBalance.enable();
    this.form.controls.initialDate.enable();
    this.formError.set(parseApiError(null));
    this.editing.set(null);
    this.creating.set(true);
  }

  protected openEdit(account: Account): void {
    this.form.reset({
      name: account.name,
      type: account.type,
      // A API devolve escala fixa (`"1234.56"`), e o campo é pt-BR: sem esta
      // conversão o formulário abria com ponto — `0.00` numa tela em que todo
      // o resto é `R$ 0,00` — e só virava vírgula depois da primeira tecla.
      initialBalance: this.toFormBalance(account),
      creditLimit: toDisplayDecimal(account.creditLimit ?? null),
      initialDate: account.initialDate,
      closingDay: account.closingDay ?? 1,
      dueDay: account.dueDay ?? 1,
    });
    // Com lançamento, o ponto de partida vira histórico: os campos ficam
    // VISÍVEIS e desabilitados, com a razão escrita ao lado. Escondê-los
    // faria a pessoa procurar onde some o que ela viu na criação.
    if (this.hasEntries(account)) {
      this.form.controls.initialBalance.disable();
      this.form.controls.initialDate.disable();
    } else {
      this.form.controls.initialBalance.enable();
      this.form.controls.initialDate.enable();
    }
    this.formError.set(parseApiError(null));
    this.creating.set(false);
    this.editing.set(account);
  }

  /**
   * A DÍVIDA DO CARTÃO EM POSITIVO, como na Início e em Faturas.
   *
   * O `currentBalance` de um cartão vem negativo porque é dívida. Impresso cru
   * sob o cabeçalho "Dívida" ele virava "-R$ 535,00" — dívida negativa lê como
   * crédito — enquanto as outras duas telas mostravam o mesmo número positivo.
   * Um conceito, três telas, dois sinais.
   */
  protected readonly abs = (value: string) => absDecimalText(value);

  /** Data da API (`YYYY-MM-DD`) no formato que o resto do app usa. */
  protected readonly date = (value: string) => fullDate(value);

  /**
   * "Tem lançamento?" sem uma chamada a mais: o saldo já vem quebrado nas
   * parcelas que o formam, e movimento pago aparece em `paidIncome`/
   * `paidExpense`. Não é exato para conta que só tem lançamento PENDENTE — e
   * nesse caso a API recusa a edição com 409, que a tela mostra.
   */
  private hasEntries(account: Account): boolean {
    return (
      /[1-9]/.test(account.paidIncome) ||
      /[1-9]/.test(account.paidExpense) ||
      account.disregardedBeforeInitialDate.count > 0
    );
  }

  protected closeForm(): void {
    this.creating.set(false);
    this.editing.set(null);
  }

  /**
   * ⚠️ A FRONTEIRA DE SINAL DO CARTÃO.
   *
   * O campo se chama **Dívida inicial** e a API guarda `initialBalance`, que é
   * um SALDO. Em cartão, dever R$ 2.000 é saldo −2.000 — o mesmo sinal que
   * `currentBalance` já usa (dívida de cartão é saldo negativo, e é por isso
   * que `creditCardDebt` sai negado do consolidado).
   *
   * Sem esta conversão o formulário mandava `+2000`, que a API lê como
   * CRÉDITO A FAVOR de dois mil. Medido contra a API real em 02/09/2026: um
   * cartão com "dívida inicial" 2.000 e uma compra de 500 devolvia
   * `creditCardDebt: -1500,00` — dívida negativa, quando a verdade é que se
   * deve 2.500.
   *
   * Em conta de caixa NÃO há inversão: ali o campo é saldo, e negativo é
   * cheque especial. Inverter os dois transformaria todo saldo em dívida.
   *
   * As duas direções vivem juntas de propósito: separadas, a próxima edição
   * do formulário mexeria numa e esqueceria a outra, e o valor daria uma
   * volta trocando de sinal só na ida.
   */
  private toApiBalance(raw: string): string {
    const api = toApiDecimal(raw);
    if (!this.formIsCard()) return api;
    // Zero não ganha sinal: "-0.00" é o mesmo número com grafia que a API
    // aceitaria e que ninguém quer ver de volta no campo.
    if (/^-?0(\.0+)?$/.test(api)) return api.replace('-', '');
    return api.startsWith('-') ? api.slice(1) : `-${api}`;
  }

  /**
   * O caminho de volta: saldo da API vira dívida no campo.
   *
   * ⚠️ **A inversão aqui é EXPLÍCITA de propósito, e hoje ela é redundante.**
   * `maskDecimalBR` descarta o sinal de menos (a parte inteira é reduzida a
   * dígitos), então `toDisplayDecimal("-2000.00")` já devolve "2.000" sozinho
   * — o campo de um cartão apareceria positivo mesmo sem esta função.
   *
   * Depender disso seria correção por acidente: no dia em que a máscara
   * aprender a exibir negativo — e ela precisa, porque hoje ela também
   * corrompe cheque especial (ver a caracterização em
   * `decimal-input.spec.ts`) —, o campo do cartão passaria a mostrar
   * "-2.000" sob o rótulo "Dívida inicial" sem que ninguém tivesse mexido
   * aqui. A conversão declara a intenção agora, para continuar certa depois.
   */
  private toFormBalance(account: Account): string {
    const raw = account.initialBalance.trim();
    if (account.type !== 'CREDIT_CARD') return toDisplayDecimal(raw);
    if (/^-?0(\.0+)?$/.test(raw)) return toDisplayDecimal(raw.replace('-', ''));
    return toDisplayDecimal(raw.startsWith('-') ? raw.slice(1) : `-${raw}`);
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;

    const value = this.form.getRawValue();
    const target = this.editing();
    const opening = this.form.controls.initialBalance.enabled;
    // Cartão leva os dois dias; conta de caixa não pode levá-los.
    // Cartão leva os dois dias e o limite; conta de caixa não pode levar
    // nenhum dos três — a API recusa com 400 nos dois sentidos.
    //
    // O limite VAZIO vira `null` na edição e some do payload na criação, e a
    // diferença é o contrato: na edição `null` é LIMPAR (a pessoa apagou o
    // campo de propósito), e na criação não há nada a limpar.
    const limiteVazio = value.creditLimit.trim() === '';
    const cardDays = this.formIsCard()
      ? {
          closingDay: Number(value.closingDay),
          dueDay: Number(value.dueDay),
          creditLimit: limiteVazio ? null : toApiDecimal(value.creditLimit),
        }
      : {};

    const request = target
      ? this.service.update(target.id, {
          name: value.name,
          type: value.type,
          ...cardDays,
          ...(opening
            ? {
                initialBalance: this.toApiBalance(value.initialBalance),
                initialDate: value.initialDate,
              }
            : {}),
        })
      : this.service.create({
          name: value.name,
          type: value.type,
          ...cardDays,
          initialBalance: this.toApiBalance(value.initialBalance),
          initialDate: value.initialDate,
        });

    this.saving.set(true);
    request.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.closeForm();
        // Mudar o dia de fechamento não reatribui o que já existe. O aviso da
        // API diz o que mudou E o que não mudou — some com ele e o usuário
        // conclui que as faturas passadas foram recalculadas.
        const warning = (saved as AccountUpdateResult).closingRuleChangeWarning;
        this.ruleWarning.set(warning ?? '');
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.formError.set(this.describe(error));
      },
    });
  }

  protected remove(account: Account): void {
    this.saving.set(true);
    this.blocked.set('');
    this.service.remove(account.id).subscribe({
      next: () => {
        this.saving.set(false);
        this.confirming.set(null);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        // 409 não é falha: é a API dizendo por que a conta precisa continuar
        // existindo. A saída é arquivar, e o próprio aviso passa a oferecê-la.
        if (error instanceof HttpErrorResponse && error.status === 409) {
          this.blocked.set(messageOf(error));
          return;
        }
        this.confirming.set(null);
        this.loadError.set('Não foi possível excluir a conta.');
      },
    });
  }

  /**
   * Recusa ao arquivar conta com saldo. Guarda a conta junto da mensagem
   * porque o caminho oferecido é uma transferência a partir DELA.
   */
  protected readonly blockedArchive = signal<{ account: Account; reason: string } | null>(null);

  protected archive(account: Account): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.loadError.set('');
    this.blockedArchive.set(null);
    this.service.archive(account.id).subscribe({
      next: () => {
        this.saving.set(false);
        this.confirming.set(null);
        this.blocked.set('');
      },
      error: (error: unknown) => {
        this.saving.set(false);
        // 409 aqui tem uma causa só: saldo diferente de zero. Conta arquivada
        // sai do total consolidado, e o dinheiro sumiria do "quanto eu tenho"
        // sem ter sido gasto. A saída é mover o saldo antes — e a tela leva
        // até ela em vez de só repetir a recusa.
        if (error instanceof HttpErrorResponse && error.status === 409) {
          this.blockedArchive.set({ account, reason: messageOf(error) });
          return;
        }
        this.loadError.set('Não foi possível arquivar a conta.');
      },
    });
  }

  protected unarchive(account: Account): void {
    this.run(this.service.unarchive(account.id), 'Não foi possível desarquivar a conta.');
  }

  /** Arquivar/desarquivar não tem confirmação: são reversíveis um no outro. */
  private run(request: Observable<AccountEntity>, failure: string): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.loadError.set('');
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.confirming.set(null);
        this.blocked.set('');
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.loadError.set(
          error instanceof HttpErrorResponse && error.status === 409 ? messageOf(error) : failure,
        );
      },
    });
  }

  /**
   * O 409 vem com `field` no corpo desde 31/08/2026, então `parseApiError`
   * resolve os dois casos sozinho — nome repetido e reescrita de saldo
   * inicial em conta com histórico.
   *
   * O que havia aqui era a heurística que motivou a mudança na API:
   *
   *     const field = message.includes('saldo inicial')
   *       ? 'initialBalance' : 'name';
   *
   * Ela funcionava e dependia da redação. Reescrever a frase do outro lado
   * — coisa que esta sessão fez várias vezes — mandaria o erro para o campo
   * errado, apontando um input correto, sem nada acusando.
   */
  private describe(error: unknown) {
    return parseApiError(error, ['name', 'type', 'initialBalance', 'initialDate']);
  }

  /** Há valor diferente de zero? Teste textual, sem converter dinheiro. */
  protected hasValue(value: string | null | undefined): boolean {
    return !!value && /[1-9]/.test(value);
  }
}

/** A mensagem que a API escreveu, que é mais específica que qualquer genérica. */
function messageOf(error: HttpErrorResponse): string {
  const body = error.error as { message?: string | string[] } | null;
  const message = Array.isArray(body?.message) ? body?.message[0] : body?.message;
  return message ?? 'Não foi possível concluir essa ação.';
}
