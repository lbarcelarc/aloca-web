import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { WalletsService } from './wallets.service';

describe('WalletsService', () => {
  let service: WalletsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(WalletsService);
    http = TestBed.inject(HttpTestingController);
  });

  it('não pede os totais por padrão', () => {
    // O param custa um replay do ledger na API: quem só precisa de nomes
    // (seletor de carteira do cadastro, destino da transferência) não paga.
    service.list().subscribe();

    const request = http.expectOne((r) => r.url === `${environment.apiUrl}/wallets`);
    expect(request.request.params.has('includeTotals')).toBe(false);
    request.flush([]);
  });

  it('pede os totais quando a tela vai exibi-los', () => {
    service.list(true).subscribe();

    const request = http.expectOne((r) => r.url === `${environment.apiUrl}/wallets`);
    expect(request.request.params.get('includeTotals')).toBe('true');
    request.flush([]);
  });

  it('ensureLoaded carrega só os nomes, e uma vez só', () => {
    service.ensureLoaded();
    const first = http.expectOne((r) => r.url === `${environment.apiUrl}/wallets`);
    expect(first.request.params.has('includeTotals')).toBe(false);
    first.flush([{ id: 'w1', name: 'Principal', isDefault: true }]);

    service.ensureLoaded();

    http.expectNone((r) => r.url === `${environment.apiUrl}/wallets`);
    expect(service.wallets()).toHaveLength(1);
  });
});
