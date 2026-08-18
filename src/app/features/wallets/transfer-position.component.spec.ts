import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { Position } from '../../core/models/portfolio.models';
import { Wallet } from '../../core/models/wallet.models';
import { WalletsService } from '../../core/services/wallets.service';
import { TransferPositionComponent } from './transfer-position.component';

const PRINCIPAL: Wallet = { id: 'w1', name: 'Principal', isDefault: true };
const RESERVA: Wallet = { id: 'w2', name: 'Reserva de emergência', isDefault: false };

const POSITION: Position = {
  quantity: '100.00000000',
  avgPrice: '38.05000000',
  totalCost: '3805.00',
  asset: { id: 'petr', ticker: 'PETR4', name: 'Petrobras PN', class: 'ACAO', currency: 'BRL' },
  custodian: { id: 'cor-a', name: 'Corretora A' },
};

describe('TransferPositionComponent', () => {
  let fixture: ComponentFixture<TransferPositionComponent>;
  let http: HttpTestingController;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    // A lista de carteiras vive no serviço; a tela só escolhe o destino.
    const wallets = TestBed.inject(WalletsService);
    wallets.list().subscribe();
    TestBed.inject(HttpTestingController)
      .expectOne(`${environment.apiUrl}/wallets`)
      .flush([PRINCIPAL, RESERVA]);

    fixture = TestBed.createComponent(TransferPositionComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('position', POSITION);
    fixture.componentRef.setInput('origin', PRINCIPAL);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
  });

  function text(): string {
    return (element.textContent ?? '').replace(/\u00a0/g, ' ');
  }

  it('diz que não é venda nem recompra, e que nada é movimentado', () => {
    const content = text();

    expect(content).toContain('não é venda nem recompra');
    expect(content).toContain('Não gera imposto');
    expect(content).toContain('não altera o preço médio');
    expect(content).toContain('não movimenta dinheiro');
  });

  it('nomeia o custodiante para separar o fato da intenção', () => {
    // Custodiante é onde o papel está; carteira é para que o dinheiro serve.
    expect(text()).toContain('continua depositado na');
    expect(text()).toContain('Corretora A');
  });

  it('não oferece campo de quantidade e explica que a posição vai inteira', () => {
    expect(element.querySelector('input[type="number"]')).toBeNull();
    expect(text()).toContain('A posição vai inteira');
    expect(text()).toContain('não pode ficar dividida entre duas carteiras');
  });

  it('não oferece a carteira de origem como destino', () => {
    const options = [...element.querySelectorAll('option')].map((option) =>
      option.textContent?.trim(),
    );

    expect(options).toContain('Reserva de emergência');
    expect(options).not.toContain('Principal');
  });

  it('o rótulo do botão fala em mover posição, nunca em transferir dinheiro', () => {
    const action = [...element.querySelectorAll('button')].map((b) => b.textContent?.trim());

    expect(action).toContain('Mover posição');
    expect(text()).not.toContain('Transferir R$');
  });

  it('envia o par ativo+custodiante e a carteira de destino', () => {
    const select = element.querySelector<HTMLSelectElement>('#transfer-target')!;
    select.value = 'w2';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    [...element.querySelectorAll('button')]
      .find((button) => button.textContent?.includes('Mover posição'))
      ?.click();

    const request = http.expectOne(`${environment.apiUrl}/wallets/transfer-position`);
    expect(request.request.body).toEqual({
      assetId: 'petr',
      custodianId: 'cor-a',
      targetWalletId: 'w2',
    });
  });
});
