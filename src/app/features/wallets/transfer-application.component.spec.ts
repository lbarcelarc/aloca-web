import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { FixedIncomeApplication } from '../../core/models/fixed-income.models';
import { Wallet } from '../../core/models/wallet.models';
import { WalletsService } from '../../core/services/wallets.service';
import { TransferApplicationComponent } from './transfer-application.component';

const PRINCIPAL: Wallet = { id: 'w1', name: 'Principal', isDefault: true };
const RESERVA: Wallet = { id: 'w2', name: 'Reserva', isDefault: false };

const APPLICATION: FixedIncomeApplication = {
  id: 'app-1',
  custodianId: 'cus-1',
  walletId: 'w1',
  paperType: 'CDB',
  indexType: 'CDI',
  contractedRate: '13.2000',
  principal: '10000.00',
  applicationDate: '2026-01-05',
  status: 'ATIVA',
  redemptionDate: null,
  grossRedemptionValue: null,
  iofWithheld: null,
  irWithheld: null,
  netRedemptionValue: null,
};

describe('TransferApplicationComponent', () => {
  let fixture: ComponentFixture<TransferApplicationComponent>;
  let http: HttpTestingController;
  let element: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    const wallets = TestBed.inject(WalletsService);
    wallets.list().subscribe();
    TestBed.inject(HttpTestingController)
      .expectOne(`${environment.apiUrl}/wallets`)
      .flush([PRINCIPAL, RESERVA]);

    fixture = TestBed.createComponent(TransferApplicationComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('application', APPLICATION);
    fixture.componentRef.setInput('origin', PRINCIPAL);
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
  });

  function text(): string {
    return (element.textContent ?? '').replace(/\u00a0/g, ' ');
  }

  it('diz que não é resgate nem reaplicação', () => {
    const content = text();

    expect(content).toContain('não é resgate nem reaplicação');
    expect(content).toContain('mesma data de aplicação');
    expect(content).toContain('mesma taxa contratada');
  });

  it('avisa que o prazo do IR não é reiniciado', () => {
    // O mal-entendido caro aqui é achar que mover reinicia a contagem da
    // tabela regressiva — mover não é evento financeiro.
    const content = text();

    expect(content).toContain('Nada de imposto muda');
    expect(content).toContain('desde a aplicação original');
  });

  it('o rótulo do botão fala em mover, não em transferir dinheiro', () => {
    const labels = [...element.querySelectorAll('button')].map((b) => b.textContent?.trim());

    expect(labels).toContain('Mover aplicação');
    expect(text()).not.toContain('Resgatar');
  });

  it('não oferece a carteira de origem como destino', () => {
    const options = [...element.querySelectorAll('option')].map((o) => o.textContent?.trim());

    expect(options).toContain('Reserva');
    expect(options).not.toContain('Principal');
  });

  it('envia só a carteira de destino, sem tocar em valor nem data', () => {
    const select = element.querySelector<HTMLSelectElement>('#app-target')!;
    select.value = 'w2';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    [...element.querySelectorAll('button')]
      .find((button) => button.textContent?.includes('Mover aplicação'))
      ?.click();

    const request = http.expectOne(
      `${environment.apiUrl}/fixed-income/applications/app-1/transfer-wallet`,
    );
    expect(request.request.body).toEqual({ targetWalletId: 'w2' });
  });
});
