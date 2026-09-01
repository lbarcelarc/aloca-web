import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { NewInvestmentComponent } from './new-investment.component';
import { figurasSemIdioma, figurasSobrescritas } from '../../shared/testing/figure-guard';
import { superficiesForaDoCartao } from '../../shared/testing/card-guard';

describe('NewInvestmentComponent', () => {
  let fixture: ComponentFixture<NewInvestmentComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    fixture = TestBed.createComponent(NewInvestmentComponent);
    fixture.detectChanges();
  });

  it('a porta única oferece os dois caminhos, e passa nas guardas', () => {
    const raiz = fixture.nativeElement as HTMLElement;
    const texto = (raiz.textContent ?? '').replace(/ /g, ' ');

    expect(texto).toContain('Comprei um ativo');
    expect(texto).toContain('Apliquei em renda fixa');
    expect({
      semIdioma: figurasSemIdioma(raiz),
      sobrescritas: figurasSobrescritas(raiz),
      foraDoCartao: superficiesForaDoCartao(raiz),
    }).toEqual({ semIdioma: [], sobrescritas: [], foraDoCartao: [] });
  });
});
