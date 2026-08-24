import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { Transaction } from '../../../core/models/cash-flow.models';
import { environment } from '../../../../environments/environment';
import { TransactionsComponent } from './transactions.component';

/** Molde de parcela, no formato exato que a API de produção devolve. */
function parcel(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 'tx-1',
    type: 'EXPENSE',
    status: 'PENDING',
    amount: '100.00',
    description: 'Geladeira',
    categoryId: 'cat-1',
    accountId: 'acc-1',
    destinationAccountId: null,
    operationId: null,
    categoryNameSnapshot: 'Casa',
    competenceDate: '2026-08-01',
    dueDate: '2026-08-10',
    paidAt: null,
    parentTransactionId: null,
    installmentNumber: 3,
    installmentTotal: 12,
    // Null como na API: só a primeira parcela carrega o total do plano.
    installmentPlanAmount: null,
    notes: null,
    ...overrides,
  };
}

describe('TransactionsComponent', () => {
  let fixture: ComponentFixture<TransactionsComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(TransactionsComponent);
    http = TestBed.inject(HttpTestingController);
  });

  /**
   * Responde às três cargas da abertura: a listagem do mês, as categorias e as
   * contas. A conta importa para o estado vazio — sem nenhuma ativa, a tela
   * manda cadastrar conta em vez de oferecer "novo lançamento", porque a API
   * recusa lançamento sem conta. Aqui devolvemos uma para exercitar a lista.
   */
  function render(transactions: Transaction[]): HTMLElement {
    fixture.detectChanges();
    http
      .expectOne((request) => request.url === `${environment.apiUrl}/transactions`)
      .flush(transactions);
    const categories = http.match(`${environment.apiUrl}/categories`);
    categories.forEach((request) => request.flush([]));
    const accounts = http.match((request) => request.url === `${environment.apiUrl}/accounts`);
    accounts.forEach((request) =>
      request.flush([{ id: 'acc-1', name: 'Nubank', archivedAt: null }]),
    );
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  /** O `Intl` separa "R$" do número com espaço não-quebrável. */
  function text(element: HTMLElement): string {
    return (element.textContent ?? '').replace(/\u00a0/g, ' ');
  }

  function actionsOf(element: HTMLElement): string[] {
    const cell = element.querySelector('td.actions');
    return [...(cell?.querySelectorAll('button') ?? [])].map((button) =>
      (button.textContent ?? '').trim(),
    );
  }

  it('identifica a parcela dentro da série em vez de parecer um lançamento solto', () => {
    const element = render([parcel()]);
    // O seletor mudou de `.badge.installment` para `.installment` na Fase 2:
    // o selo passou a ser a diretiva appBadge, que aplica `ui-badge`. A classe
    // `installment` é o gancho semântico e continua no elemento — o que este
    // teste verifica (o chip, seu texto e seu rótulo acessível) é o mesmo.
    const chip = element.querySelector('.installment');

    expect(chip?.textContent?.trim()).toBe('3/12');
    expect(chip?.getAttribute('aria-label')).toBe('Parcela 3 de 12 — ver série');
    // O total do plano só existe na primeira parcela; aqui não deve ser inventado.
    expect(text(element)).not.toContain('plano de');
  });

  it('mostra o total do plano na primeira parcela, que é quem o carrega', () => {
    const element = render([parcel({ installmentNumber: 1, installmentPlanAmount: '1200.00' })]);
    expect(text(element)).toContain('plano de R$ 1.200,00');
  });

  it('oferece pagar, editar, editar série, cancelar e excluir numa parcela pendente', () => {
    const element = render([parcel()]);
    expect(actionsOf(element)).toEqual(['Pagar', 'Editar', 'Editar série', 'Cancelar', 'Excluir']);
  });

  it('numa parcela paga oferece só desfazer o pagamento, que é o que a API aceita', () => {
    // A API recusa editar, cancelar e excluir uma paga, apontando o /unpay.
    // Antes a tela só informava isso; agora ela oferece o caminho — e
    // continua não oferecendo nenhuma das três que seriam recusadas.
    const element = render([parcel({ status: 'PAID', paidAt: '2026-08-10T14:30:00.000Z' })]);

    expect(actionsOf(element)).toEqual(['Desfazer pagamento']);
    expect(text(element)).toContain('em 10/08/2026');
  });

  it('renderiza transferência sem categoria e sem sinal, e oferece a edição própria', () => {
    // O RISCO DESTE BLOCO: `categoryNameSnapshot` é NULO só em transferência.
    // Interpolar direto deixaria a célula vazia, parecendo dado faltando — e o
    // sinal de despesa pintaria de vermelho um dinheiro que não foi gasto.
    const element = render([
      parcel({
        type: 'TRANSFER',
        categoryId: null,
        categoryNameSnapshot: null,
        destinationAccountId: 'acc-2',
        installmentNumber: 1,
        installmentTotal: 1,
        description: 'Reserva do mês',
      }),
    ]);

    expect(text(element)).toContain('Transferência');
    // Nem "receita" nem "despesa": não é nenhuma das duas.
    expect(text(element)).not.toContain('despesa');
    expect(text(element)).not.toContain('receita');
    // Editar EXISTE, mas leva ao formulário de transferência, não ao de
    // lançamento: aquele exige categoria, e a API responde 400 a `categoryId`
    // numa transferência. Medido em 24/08/2026: o PATCH aceita descrição,
    // valor e vencimento.
    expect(actionsOf(element)).toContain('Editar');
    expect(actionsOf(element)).toContain('Pagar');
  });

  it('marca a linha vinda de operação e não oferece caminho que a API recusa', () => {
    // Aporte: sai da conta e vai para o investimento, que NÃO é conta — o
    // lado nulo é o próprio investimento, não dado faltando.
    const element = render([
      parcel({
        type: 'TRANSFER',
        status: 'PAID',
        categoryId: null,
        categoryNameSnapshot: null,
        accountId: 'acc-1',
        destinationAccountId: null,
        operationId: 'op-1',
        installmentNumber: 1,
        installmentTotal: 1,
        description: 'Compra de PETR4',
      }),
    ]);

    expect(text(element)).toContain('Investimento');
    // Editar, desfazer pagamento e excluir respondem 409 apontando a
    // operação. Nenhum é oferecido.
    expect(actionsOf(element)).toEqual([]);
    expect(text(element)).toContain('Alterada pela operação');
  });

  it('numa venda, o lado sem conta é o investimento e não um traço', () => {
    const element = render([
      parcel({
        type: 'TRANSFER',
        status: 'PAID',
        categoryId: null,
        categoryNameSnapshot: null,
        accountId: null,
        destinationAccountId: 'acc-1',
        operationId: 'op-2',
        installmentNumber: 1,
        installmentTotal: 1,
        description: 'Venda de PETR4',
      }),
    ]);

    expect(text(element)).toContain('Investimento → Nubank');
  });

  it('não oferece ações numa transação cancelada', () => {
    const element = render([parcel({ status: 'CANCELED' })]);
    expect(actionsOf(element)).toEqual([]);
  });

  it('esconde "editar série" num lançamento sem parcelamento', () => {
    const element = render([parcel({ installmentTotal: 1, installmentNumber: 1 })]);

    expect(element.querySelector('.installment')).toBeNull();
    expect(actionsOf(element)).toEqual(['Pagar', 'Editar', 'Cancelar', 'Excluir']);
  });
});
