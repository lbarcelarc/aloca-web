import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppUpdateService } from '../../core/services/app-update.service';
import { UpdateBannerComponent } from './update-banner.component';

/**
 * O `AppUpdateService` real depende do `SwUpdate`, que só existe com service
 * worker registrado. O que este teste precisa provar é da faixa: que ela
 * aparece, que diz o que está acontecendo e que os dois botões fazem o que
 * prometem — então o serviço entra como dobro.
 */
class FakeUpdates {
  readonly pending = signal(false);
  readonly available = this.pending.asReadonly();
  readonly reload = vi.fn(() => Promise.resolve());
  readonly dismiss = vi.fn(() => this.pending.set(false));
}

describe('UpdateBannerComponent', () => {
  let fixture: ComponentFixture<UpdateBannerComponent>;
  let updates: FakeUpdates;

  beforeEach(() => {
    updates = new FakeUpdates();
    TestBed.configureTestingModule({
      providers: [{ provide: AppUpdateService, useValue: updates }],
    });
    fixture = TestBed.createComponent(UpdateBannerComponent);
    fixture.detectChanges();
  });

  function text(): string {
    return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
  }

  function button(label: string): HTMLButtonElement | undefined {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(
      (element) => (element.textContent ?? '').trim() === label,
    ) as HTMLButtonElement | undefined;
  }

  it('não ocupa a tela quando não há versão nova', () => {
    expect(text()).toBe('');
  });

  it('anuncia a versão nova e diz que a atual continua valendo até recarregar', () => {
    updates.pending.set(true);
    fixture.detectChanges();

    // Sem esta frase o aviso vira "algo mudou": o que importa é que a pessoa
    // saiba que NÃO está vendo a versão nova ainda.
    expect(text()).toContain('Tem uma versão nova');
    expect(text()).toContain('próxima recarga');
  });

  it('recarrega só quando pedido — nunca sozinho', () => {
    updates.pending.set(true);
    fixture.detectChanges();

    // A faixa apareceu e nada recarregou: há formulário de lançamento e de
    // importação neste app, e recarga automática jogaria fora o que foi
    // digitado.
    expect(updates.reload).not.toHaveBeenCalled();

    button('Recarregar')!.click();
    expect(updates.reload).toHaveBeenCalledOnce();
  });

  it('"Agora não" fecha a faixa sem recarregar', () => {
    updates.pending.set(true);
    fixture.detectChanges();

    button('Agora não')!.click();
    fixture.detectChanges();

    expect(updates.reload).not.toHaveBeenCalled();
    expect(text()).toBe('');
  });
});
