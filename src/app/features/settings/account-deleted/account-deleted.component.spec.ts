import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { AccountDeletedComponent } from './account-deleted.component';
import { AccountDeletionState } from '../../../state/account-deletion.state';
import { superficiesForaDoCartao } from '../../../shared/testing/card-guard';
import { figurasSemIdioma, figurasSobrescritas } from '../../../shared/testing/figure-guard';
import { assertIconesDecorativos } from '../../../shared/testing/icon-guard';

/** O recibo como a API devolveu, medido em 11/09/2026. */
const RECIBO = {
  deletedAt: '2026-09-11T00:17:07.569Z',
  user: { id: 1, email: 'lucas@aloca.test', name: 'Lucas Barcelar' },
  deleted: {
    transactions: 3,
    recurrence_rules: 0,
    budgets: 0,
    fixed_income_applications: 0,
    operations: 0,
    tax_monthly_assessments: 0,
    patrimony_snapshots: 0,
    refresh_tokens: 1,
    accounts: 1,
    categories: 17,
    assets: 0,
    custodians: 0,
    import_batches: 0,
  },
  totalRows: 23,
  answers:
    'O que foi apagado desta conta, tabela por tabela, e quando. É o único registro que sobra: a exclusão é imediata e não tem desfazer.',
  doesNotAnswer:
    'Não diz que o acesso caiu na mesma hora. Os refresh tokens foram apagados, então não há como renovar a sessão, mas o token de acesso já emitido continua válido até expirar — a validação dele não consulta o banco.',
};

/**
 * O RECIBO É A ÚLTIMA TELA, e o único registro que sobra da exclusão. Tudo
 * aqui lê o DOM renderizado: é a regra da casa, e num documento que não tem
 * segunda via ela vale em dobro.
 */
describe('AccountDeletedComponent', () => {
  let fixture: ComponentFixture<AccountDeletedComponent>;
  let element: HTMLElement;
  let state: AccountDeletionState;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    state = TestBed.inject(AccountDeletionState);
    fixture = TestBed.createComponent(AccountDeletedComponent);
    element = fixture.nativeElement as HTMLElement;
  });

  function render(recibo: unknown = RECIBO): string {
    if (recibo) state.set(recibo as typeof RECIBO);
    fixture.detectChanges();
    expect(superficiesForaDoCartao(element)).toEqual([]);
    expect(figurasSemIdioma(element)).toEqual([]);
    expect(figurasSobrescritas(element)).toEqual([]);
    assertIconesDecorativos(element);
    return (element.textContent ?? '').replace(/ /g, ' ');
  }

  const linhas = () =>
    Array.from(element.querySelectorAll('tbody tr')).map((tr) => ({
      rotulo: tr.querySelector('th')?.textContent?.trim(),
      linhas: Number(tr.querySelector('td')?.textContent?.trim()),
    }));

  it('mostra o inventário tabela por tabela, com as palavras da tela', () => {
    const texto = render();

    expect(texto).toContain('Conta excluída');
    expect(texto).toContain('lucas@aloca.test');
    expect(linhas()).toContainEqual({ rotulo: 'lançamentos', linhas: 3 });
    expect(linhas()).toContainEqual({ rotulo: 'categorias', linhas: 17 });
  });

  /**
   * ⚠️ O DEFEITO QUE A MEDIÇÃO ACHOU: `totalRows` é 23 e as linhas de `deleted`
   * somam 22 — a API conta o registro do usuário sem listá-lo. Uma coluna que
   * não fecha, no único documento que sobra, é a mesma classe da fatura ao lado
   * da dívida sem a explicação da diferença.
   */
  it('A COLUNA FECHA: as linhas somam exatamente o total exibido', () => {
    render();

    const soma = linhas().reduce((acc, l) => acc + l.linhas, 0);
    const total = Number(element.querySelector('tfoot td')?.textContent?.trim());

    expect(total).toBe(23);
    expect(soma).toBe(total);
    expect(linhas()).toContainEqual({ rotulo: 'o registro da conta', linhas: 1 });
  });

  it('zero aparece, porque é prova de que não havia nada', () => {
    render();

    expect(linhas()).toContainEqual({ rotulo: 'operações da carteira', linhas: 0 });
  });

  it('TESTE PELO NEGATIVO: tabela que a tela não conhece aparece assim mesmo', () => {
    render({ ...RECIBO, deleted: { ...RECIBO.deleted, tabela_nova: 5 }, totalRows: 28 });

    expect(linhas()).toContainEqual({ rotulo: 'tabela_nova', linhas: 5 });
  });

  it('renderiza as duas frases da API como vieram', () => {
    const texto = render();

    // Mesma regra do `answers` da série: quem diz o que este documento é, e o
    // que ele não diz, é a API.
    expect(texto).toContain('É o único registro que sobra');
    expect(texto).toContain('o token de acesso já emitido continua válido até expirar');
  });

  it('avisa que o recibo não volta', () => {
    // Ele não é guardado em lugar nenhum: não há mais conta onde guardar.
    expect(render()).toContain('Este recibo aparece uma vez só');
  });

  it('sem recibo em memória, NÃO afirma que alguma conta foi excluída', () => {
    // Alguém abriu a rota direto, ou recarregou. A tela não sabe de exclusão
    // nenhuma, e dizer que houve uma seria inventar.
    const texto = render(null);

    expect(texto).toContain('Nada para mostrar aqui');
    expect(texto).not.toContain('Conta excluída da');
    expect(element.querySelector('table')).toBeNull();
  });
});
