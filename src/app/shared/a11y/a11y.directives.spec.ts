import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { beforeEach, describe, expect, it } from 'vitest';
import { ControlA11yDirective } from './control-a11y.directive';
import { FormA11yDirective } from './form-a11y.directive';
import { FieldErrorsComponent } from '../components/field-errors.component';

/**
 * Formulário mínimo com a MESMA estrutura dos formulários do app: `.ui-field`
 * com rótulo, controle, `.hint` e `app-field-errors`. É a estrutura que a
 * diretiva percorre, então o teste tem de reproduzi-la — não um `input` solto.
 */
@Component({
  standalone: true,
  imports: [ReactiveFormsModule, ControlA11yDirective, FormA11yDirective, FieldErrorsComponent],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()">
      <div class="ui-field">
        <label for="nome">Nome</label>
        <input id="nome" type="text" formControlName="nome" />
        <span class="hint">Como aparece na lista.</span>
        <app-field-errors [messages]="erros()" />
      </div>
      <div class="ui-field">
        <label for="valor">Valor</label>
        <input id="valor" type="text" formControlName="valor" />
        <app-field-errors [messages]="[]" />
      </div>
      <button type="submit">Salvar</button>
    </form>
  `,
})
class HostComponent {
  private readonly builder = new FormBuilder();
  readonly form = this.builder.nonNullable.group({
    nome: ['', [Validators.required]],
    valor: ['', [Validators.required]],
  });
  erros(): string[] {
    const c = this.form.controls.nome;
    return c.touched && c.invalid ? ['Informe o nome.'] : [];
  }
  submit(): void {
    this.form.markAllAsTouched();
  }
}

describe('acessibilidade de formulário', () => {
  let fixture: ComponentFixture<HostComponent>;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    fixture = TestBed.createComponent(HostComponent);
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  function campo(id: string): HTMLInputElement {
    return element.querySelector<HTMLInputElement>(`#${id}`)!;
  }

  function submeter(): void {
    element.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true }));
    fixture.detectChanges();
  }

  /**
   * Pelo negativo: campo que a pessoa ainda não tocou NÃO pode nascer
   * marcado como erro. Um formulário que abre todo vermelho é ruído, não
   * ajuda.
   */
  it('não marca nada como inválido antes de a pessoa mexer', () => {
    expect(campo('nome').getAttribute('aria-invalid')).toBeNull();
    expect(campo('nome').classList.contains('is-invalid')).toBe(false);
    expect(element.querySelectorAll('[role="alert"]').length).toBe(0);
  });

  it('marca aria-invalid e a classe visual depois do submit inválido', () => {
    submeter();

    expect(campo('nome').getAttribute('aria-invalid')).toBe('true');
    expect(campo('nome').classList.contains('is-invalid')).toBe(true);
    expect(campo('valor').getAttribute('aria-invalid')).toBe('true');
  });

  it('anuncia a mensagem com role="alert"', () => {
    submeter();
    const alerta = element.querySelector('[role="alert"]');

    expect(alerta).not.toBeNull();
    expect(alerta!.textContent).toContain('Informe o nome.');
  });

  /** O sinal não pode ser só a cor: o glifo é o segundo sinal (1.4.1). */
  it('acompanha a mensagem de um sinal que não depende de cor', () => {
    submeter();

    expect(element.querySelector('.field-errors .mark')?.textContent).toContain('⚠');
    expect(element.querySelector('.field-errors .mark')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('liga a dica visível ao controle desde o início', () => {
    const descrito = campo('nome').getAttribute('aria-describedby');
    expect(descrito).toBeTruthy();

    const ids = descrito!.split(' ');
    // Pelo negativo: contêiner de erro VAZIO não entra. Descrever um campo
    // com um elemento sem texto faz o leitor anunciar o nome e emudecer.
    expect(ids.length).toBe(1);
    expect(element.querySelector(`#${ids[0]}`)!.textContent).toContain('Como aparece na lista.');
  });

  /**
   * A mensagem local nasce dentro de um `@if`, depois do primeiro toque. Se a
   * ligação fosse calculada uma vez só, ela apontaria para o contêiner das
   * mensagens da API — medido na tela: `aria-describedby` resolvia e o texto
   * descrito vinha vazio.
   */
  it('passa a descrever também a mensagem depois do submit', async () => {
    submeter();
    // O observador de mutação entrega em microtask: a espera aqui é o mesmo
    // intervalo que o navegador leva entre pintar a mensagem e a ligação
    // existir — dentro do mesmo quadro.
    await Promise.resolve();
    fixture.detectChanges();
    const ids = campo('nome').getAttribute('aria-describedby')!.split(' ');

    expect(ids.length).toBe(2);
    for (const id of ids) expect(element.querySelector(`#${id}`)).not.toBeNull();
    const descrito = ids.map((id) => element.querySelector(`#${id}`)!.textContent).join(' ');
    expect(descrito).toContain('Como aparece na lista.');
    expect(descrito).toContain('Informe o nome.');
  });

  it('leva o foco ao primeiro campo inválido no submit', async () => {
    campo('valor').focus();
    submeter();
    await new Promise((r) => setTimeout(r, 0));

    expect(document.activeElement).toBe(campo('nome'));
  });

  it('não mexe no foco quando o formulário está válido', async () => {
    fixture.componentInstance.form.setValue({ nome: 'Casa', valor: '10' });
    fixture.detectChanges();
    const botao = element.querySelector('button')!;
    botao.focus();
    submeter();
    await new Promise((r) => setTimeout(r, 0));

    expect(document.activeElement).toBe(botao);
  });
});
