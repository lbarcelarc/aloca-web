import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../environments/environment';
import { TransactionsComponent } from '../features/cash-flow/transactions/transactions.component';

/**
 * ID QUE CHEGA PELA ROTA É TEXTO, SEMPRE.
 *
 * `queryParamMap.get('accountId')` devolve `"3"` mesmo com a URL trazendo um
 * id numérico — o Angular não converte e não teria como saber que ali mora um
 * número. Comparar esse texto com o `id` da conta (`number`) dá falso em
 * TODOS os casos, e o modo de falha é mudo: a lista carrega, a tela não
 * quebra, e o recorte simplesmente não é reconhecido.
 *
 * O teste lê o DOM: é onde a diferença aparece. Com a conversão, a tela
 * NOMEIA a conta do recorte; sem ela, cai no genérico "uma conta".
 */
describe('id vindo da rota', () => {
  let fixture: ComponentFixture<TransactionsComponent>;
  let http: HttpTestingController;

  const CONTAS = [
    { id: 3, name: 'Nubank', archivedAt: null },
    { id: 4, name: 'Inter', archivedAt: null },
  ];

  function montar(params: Record<string, string>): HTMLElement {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap(params)),
            snapshot: { queryParams: params },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(TransactionsComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    http.match((r) => r.url === `${environment.apiUrl}/transactions`).forEach((r) => r.flush([]));
    http.match(`${environment.apiUrl}/categories`).forEach((r) => r.flush([]));
    http.match((r) => r.url === `${environment.apiUrl}/accounts`).forEach((r) => r.flush(CONTAS));
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function texto(el: HTMLElement): string {
    return (el.textContent ?? '').replace(/ /g, ' ');
  }

  /** A faixa de recorte — o único lugar que NOMEIA a conta filtrada. */
  function recorte(el: HTMLElement): string {
    return (el.querySelector('.filtered')?.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  it('reconhece a conta do recorte e a nomeia na tela', () => {
    const el = montar({ accountId: '3' });

    expect(recorte(el)).toContain('Nubank');
    // Pelo negativo: sem conversão o `find` não acha nada e a faixa cai no
    // genérico. É assim que o defeito apareceria para quem usa — a tela
    // funcionando, sem dizer de qual conta está falando.
    expect(recorte(el)).not.toContain('uma conta');
  });

  /**
   * NÃO HÁ TESTE AQUI DE "o recorte de conta chega à API", e a ausência é
   * deliberada: `TransactionsService.list` monta a query com `month`,
   * `status`, `type` e `categoryId` e IGNORA `accountId`. O recorte por conta
   * é anterior a esta migração e nunca saiu do front — está registrado como
   * achado, não consertado aqui, porque mandá-lo agora muda o que a tela
   * mostra, e isso é decisão de produto, não conversão de tipo.
   */

  /**
   * Pelo negativo, e é o caso da migração: um uuid guardado num link antigo
   * (favorito, aba aberta desde ontem) não pode virar recorte. Mandado à API,
   * ele volta 400 do `ParseIntPipe`; ignorado, a tela mostra o mês inteiro,
   * que é o que "sem recorte" significa.
   */
  it('não vira recorte quando o valor não é id', () => {
    for (const valor of ['abc', '3f1c2b7e-9a44-4d0e-8f2a-1c5b7e9a4400', '4.2']) {
      TestBed.resetTestingModule();
      const el = montar({ accountId: valor });
      expect(el.querySelector('.filtered'), valor).toBeNull();
    }
  });
});
