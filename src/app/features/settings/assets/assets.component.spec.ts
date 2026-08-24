import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { AssetsComponent } from './assets.component';

const ATIVO = {
  id: 'asset-1',
  ticker: 'PETR4',
  name: 'Petrobras PN',
  class: 'ACAO',
  currency: 'BRL',
};

/**
 * O CICLO DE ABERTURA DO MODAL, lido na tela.
 *
 * Esta tela não tinha teste nenhum, e foi ela que quebrou: o template
 * comparava `editing() !== null`, que é a condição das telas irmãs, onde o
 * sinal tem dois estados. Aqui `null` significa "criando" e `undefined` é que
 * é fechado — então o modal abria sozinho ao entrar e nem Cancelar nem X o
 * fechavam.
 *
 * Nada disso aparece em teste que chama método: `closeForm()` sempre fez o que
 * prometia. O que prova é o modal estar ou não estar no DOM depois do clique.
 */
describe('AssetsComponent', () => {
  let fixture: ComponentFixture<AssetsComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(AssetsComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.match((r) => r.url === `${environment.apiUrl}/assets`).forEach((r) => r.flush([ATIVO]));
    fixture.detectChanges();
  });

  function modal(): HTMLElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector('app-modal');
  }

  function botao(label: string): HTMLElement | undefined {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button, a')).find(
      (element) => (element.textContent ?? '').trim() === label,
    ) as HTMLElement | undefined;
  }

  it('não abre o formulário sozinho ao entrar na tela', () => {
    expect(modal()).toBeNull();
  });

  it('"Novo ativo" abre o formulário', () => {
    botao('Novo ativo')!.click();
    fixture.detectChanges();

    expect(modal()).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).textContent ?? '').toContain('Novo ativo');
  });

  it('Cancelar FECHA o formulário', () => {
    botao('Novo ativo')!.click();
    fixture.detectChanges();
    expect(modal()).not.toBeNull();

    botao('Cancelar')!.click();
    fixture.detectChanges();

    expect(modal()).toBeNull();
  });

  it('o X do cabeçalho FECHA o formulário', () => {
    botao('Novo ativo')!.click();
    fixture.detectChanges();

    const fechar = (fixture.nativeElement as HTMLElement).querySelector(
      'app-modal [aria-label="Fechar"], app-modal button.close',
    ) as HTMLElement | null;
    // Se o botão de fechar mudar de marcação, o teste falha aqui em vez de
    // passar sem exercitar nada.
    expect(fechar).not.toBeNull();
    fechar!.click();
    fixture.detectChanges();

    expect(modal()).toBeNull();
  });

  it('abrir a edição de um ativo também abre o formulário', () => {
    botao('Editar')!.click();
    fixture.detectChanges();

    expect(modal()).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).textContent ?? '').toContain('Editar ativo');
  });
});
