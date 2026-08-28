import { Component, DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { SwUpdate, VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppUpdateService } from './app-update.service';
import { UpdateBannerComponent } from '../../shared/components/update-banner.component';
import { requestStatusInterceptor } from '../interceptors/request-status.interceptor';

/** Casca mínima só para a faixa ter onde ser renderizada. */
@Component({
  standalone: true,
  imports: [UpdateBannerComponent],
  template: `<app-update-banner />`,
})
class Host {}

class FakeSwUpdate {
  readonly isEnabled = true;
  readonly versionUpdates = new Subject<VersionEvent>();
  readonly unrecoverable = new Subject<unknown>();
  readonly activateUpdate = vi.fn(() => Promise.resolve(true));
  checkForUpdate = vi.fn(() => Promise.resolve(true));
}

describe('AppUpdateService — recarga automática', () => {
  let sw: FakeSwUpdate;
  let recarregou: ReturnType<typeof vi.fn>;
  const criados: HTMLElement[] = [];

  beforeEach(() => {
    sw = new FakeSwUpdate();
    recarregou = vi.fn();
    /**
     * `location` não é redefinível no `document` do jsdom, então o teste
     * injeta um DOCUMENT que DELEGA tudo ao real — `querySelector`,
     * `addEventListener` — e troca só o `location`. Um dobro inteiro faria as
     * provas de DOM olharem para um documento vazio, e elas são metade do que
     * está sendo testado aqui.
     */
    const docFalso = new Proxy(document, {
      get(alvo, prop) {
        if (prop === 'location') return { reload: recarregou };
        const valor = Reflect.get(alvo, prop) as unknown;
        return typeof valor === 'function' ? (valor as () => unknown).bind(alvo) : valor;
      },
    });

    TestBed.configureTestingModule({
      imports: [Host],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([requestStatusInterceptor])),
        provideHttpClientTesting(),
        { provide: SwUpdate, useValue: sw },
        { provide: DOCUMENT, useValue: docFalso },
      ],
    });
  });

  afterEach(() => {
    criados.forEach((e) => e.remove());
    criados.length = 0;
  });

  function poe(html: string): void {
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    criados.push(host);
  }

  /** Renderiza a faixa e devolve o ELEMENTO — não o texto da página. */
  function faixa(): HTMLElement | null {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('.update-banner');
  }

  async function versaoPronta(): Promise<void> {
    // O serviço só assina o `versionUpdates` quando é criado — emitir antes
    // disso não chegaria a ninguém.
    TestBed.inject(AppUpdateService);
    sw.versionUpdates.next({
      type: 'VERSION_READY',
      currentVersion: { hash: 'a' },
      latestVersion: { hash: 'b' },
    } as VersionEvent);
    await Promise.resolve();
    await Promise.resolve();
  }

  it('sem nada a perder, recarrega sozinho e a faixa não aparece', async () => {
    await versaoPronta();

    expect(sw.activateUpdate).toHaveBeenCalled();
    expect(recarregou).toHaveBeenCalled();
    // A asserção é no ELEMENTO: procurar o texto na página inteira acharia o
    // mesmo texto vindo de qualquer outro lugar.
    expect(faixa()).toBeNull();
  });

  it('com diálogo aberto, NÃO recarrega e a faixa aparece', async () => {
    poe('<app-modal><button>x</button></app-modal>');

    await versaoPronta();

    expect(recarregou).not.toHaveBeenCalled();
    expect(sw.activateUpdate).not.toHaveBeenCalled();
    expect(faixa()).not.toBeNull();
    expect(TestBed.inject(AppUpdateService).blockedReason()).toBe('dialogo');
  });

  it('com formulário sujo, NÃO recarrega', async () => {
    poe('<form class="ng-dirty"><input /></form>');

    await versaoPronta();

    expect(recarregou).not.toHaveBeenCalled();
    expect(faixa()).not.toBeNull();
    expect(TestBed.inject(AppUpdateService).blockedReason()).toBe('formulario');
  });

  /** O caso da importação da B3, que não mora em formulário. */
  it('com interação fora de formulário, NÃO recarrega', async () => {
    TestBed.inject(AppUpdateService);
    poe('<input type="file" />');
    document
      .querySelector('input[type=file]')!
      .dispatchEvent(new Event('change', { bubbles: true }));

    await versaoPronta();

    expect(recarregou).not.toHaveBeenCalled();
    expect(TestBed.inject(AppUpdateService).blockedReason()).toBe('interacao');
  });

  it('o botão da faixa recarrega mesmo com trabalho na tela — a escolha é de quem clica', async () => {
    poe('<form class="ng-dirty"><input /></form>');
    await versaoPronta();

    const banner = faixa()!;
    const botao = [...banner.querySelectorAll('button')].find(
      (b) => (b.textContent ?? '').trim() === 'Recarregar',
    )!;
    botao.click();
    await Promise.resolve();

    expect(recarregou).toHaveBeenCalled();
  });
});
