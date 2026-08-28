import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HttpClient } from '@angular/common/http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { UnsavedWorkService } from './unsaved-work.service';
import { requestStatusInterceptor } from '../interceptors/request-status.interceptor';
import { environment } from '../../../environments/environment';

/**
 * As quatro provas de "há o que perder". Nenhuma delas conhece tela: são
 * propriedades do DOM e da interação, e é isso que faz tela nova entrar
 * coberta sem registro nenhum.
 */
describe('UnsavedWorkService', () => {
  let service: UnsavedWorkService;
  let http: HttpTestingController;
  const criados: HTMLElement[] = [];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        // O contador de escritas é alimentado pelo interceptor; sem ele
        // registrado, a prova de rede não teria como existir.
        provideHttpClient(withInterceptors([requestStatusInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(UnsavedWorkService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    criados.forEach((e) => e.remove());
    criados.length = 0;
  });

  function poe(html: string): HTMLElement {
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    criados.push(host);
    return host;
  }

  it('tela parada não tem o que perder', () => {
    expect(service.reason()).toBeNull();
    expect(service.has()).toBe(false);
  });

  it('diálogo aberto bloqueia', () => {
    poe('<app-modal><button>x</button></app-modal>');

    expect(service.reason()).toBe('dialogo');
  });

  /**
   * `ng-dirty` no `<form>` é aplicado pelo próprio Angular em todo formulário
   * reativo. Não há o que registrar, e por isso formulário novo já nasce
   * coberto.
   */
  it('formulário sujo bloqueia', () => {
    poe('<form class="ng-untouched ng-dirty ng-valid"><input /></form>');

    expect(service.reason()).toBe('formulario');
  });

  it('formulário limpo NÃO bloqueia', () => {
    poe('<form class="ng-untouched ng-pristine ng-valid"><input /></form>');

    expect(service.reason()).toBeNull();
  });

  /**
   * O caso da importação da B3: o preview e o mapeamento de corretoras vivem
   * em signals, não em controles de formulário — nenhuma prova de DOM os vê.
   * O que os denuncia é a interação que os criou: escolher o arquivo é
   * `change`.
   */
  it('interação fora de formulário bloqueia', () => {
    const host = poe('<input type="file" />');
    host.querySelector('input')!.dispatchEvent(new Event('change', { bubbles: true }));

    expect(service.reason()).toBe('interacao');
  });

  it('escrita em voo bloqueia; leitura em voo não', () => {
    const client = TestBed.inject(HttpClient);

    client.get(`${environment.apiUrl}/accounts`).subscribe();
    expect(service.reason(), 'GET não pode bloquear').toBeNull();
    http.expectOne(`${environment.apiUrl}/accounts`).flush([]);

    client.post(`${environment.apiUrl}/transactions`, {}).subscribe();
    expect(service.reason()).toBe('escrita');
    http.expectOne(`${environment.apiUrl}/transactions`).flush({});
    expect(service.reason()).toBeNull();
  });

  it('navegar zera a interação — o trabalho anterior foi salvo ou abandonado', async () => {
    const host = poe('<input />');
    host.querySelector('input')!.dispatchEvent(new Event('input', { bubbles: true }));
    expect(service.reason()).toBe('interacao');

    await TestBed.inject(Router).navigateByUrl('/');

    expect(service.reason()).toBeNull();
  });

  /** A ordem importa para o diagnóstico: o motivo mais específico primeiro. */
  it('com diálogo e interação juntos, responde o diálogo', () => {
    poe('<app-modal></app-modal>');
    document.body.dispatchEvent(new Event('change', { bubbles: true }));

    expect(service.reason()).toBe('dialogo');
  });
});
