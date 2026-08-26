import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { SettingsComponent, formatUptime } from './settings.component';

const USER = {
  id: 'u1',
  email: 'lucas@aloca.test',
  name: 'Lucas',
  baseCurrency: 'BRL',
  timezone: 'America/Sao_Paulo',
  emailVerifiedAt: null,
  createdAt: '2026-08-18T21:00:00.000Z',
};

describe('SettingsComponent', () => {
  let fixture: ComponentFixture<SettingsComponent>;
  let http: HttpTestingController;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(SettingsComponent);
    http = TestBed.inject(HttpTestingController);
    element = fixture.nativeElement as HTMLElement;
  });

  function load(options: { user?: unknown; healthFails?: boolean } = {}): string {
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/users/me`).flush(options.user ?? USER);
    const health = http.expectOne(`${environment.apiUrl}/health`);
    if (options.healthFails) {
      health.error(new ProgressEvent('error'), { status: 0, statusText: 'sem resposta' });
    } else {
      health.flush({ status: 'ok', uptimeSeconds: 3600, timestamp: '2026-08-19T00:00:00.000Z' });
    }
    fixture.detectChanges();
    return (element.textContent ?? '').replace(/ /g, ' ');
  }

  it('mostra o perfil como leitura e diz por que não dá para editar', () => {
    const content = load();

    expect(content).toContain('Lucas');
    expect(content).toContain('lucas@aloca.test');
    expect(content).toContain('BRL');
    expect(content).toContain('America/Sao_Paulo');
    expect(content).toContain('18/08/2026');
    expect(content).toContain('Editar o perfil e trocar a senha ainda não estão nesta tela');
    // Campo desabilitado sugeriria que um dia habilita sozinho.
    expect(element.querySelectorAll('input')).toHaveLength(0);
  });

  it('não rotula o e-mail como não verificado', () => {
    // Não existe fluxo de verificação na API: o rótulo criaria uma pendência
    // que o usuário não tem como resolver.
    const content = load();

    expect(content).not.toContain('não verificado');
    expect(content).not.toContain('verificar e-mail');
  });

  it('explica o alcance real do logout', () => {
    const content = load();

    expect(content).toContain('encerra esta sessão neste navegador');
    expect(content).toContain('continua conectado até o acesso dele expirar');
    expect(content).toContain('ainda não dá para encerrar todas as sessões de uma vez');
  });

  it('mostra para qual API a tela está apontando', () => {
    const content = load();

    expect(content).toContain(environment.apiUrl);
  });

  it('distingue serviço no ar de serviço sem resposta', () => {
    expect(load()).toContain('no ar');

    fixture = TestBed.createComponent(SettingsComponent);
    http = TestBed.inject(HttpTestingController);
    element = fixture.nativeElement as HTMLElement;
    const content = load({ healthFails: true });

    expect(content).toContain('sem resposta');
    expect(content).toContain('hiberna depois de alguns minutos parado');
  });

  it('falha do perfil não derruba a tela', () => {
    fixture.detectChanges();
    http
      .expectOne(`${environment.apiUrl}/users/me`)
      .error(new ProgressEvent('error'), { status: 500, statusText: 'erro' });
    http
      .expectOne(`${environment.apiUrl}/health`)
      .flush({ status: 'ok', uptimeSeconds: 10, timestamp: '2026-08-19T00:00:00.000Z' });
    fixture.detectChanges();
    const content = (element.textContent ?? '').replace(/ /g, ' ');

    expect(content).toContain('Não foi possível carregar o perfil');
    // Os outros blocos seguem lá.
    expect(content).toContain('Sair desta sessão');
    expect(content).toContain('no ar');
  });
});

describe('formatUptime', () => {
  it('resume o tempo de pé em unidade legível', () => {
    expect(formatUptime(45)).toBe('45 s');
    expect(formatUptime(600)).toBe('10 min');
    expect(formatUptime(7200)).toBe('2 h');
    expect(formatUptime(172800)).toBe('2 dias');
  });

  it('não inventa valor para entrada inválida', () => {
    expect(formatUptime(Number.NaN)).toBe('');
    expect(formatUptime(-1)).toBe('');
  });
});
