import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Espaço reservado enquanto carrega.
 *
 * Existe por causa do cold start: a API hiberna e a primeira resposta da
 * sessão pode levar ~50 s. Uma tela em branco por 50 s parece travada; o
 * esqueleto mostra que há algo vindo e onde vai aparecer. O aviso explicando
 * a demora continua sendo o `app-cold-start-notice`.
 */
@Component({
  selector: 'app-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './skeleton.component.html',
  styleUrl: './skeleton.component.scss',
  host: { role: 'presentation' },
})
export class SkeletonComponent {
  readonly lines = input(1);
  readonly height = input('1rem');

  protected get items(): number[] {
    return Array.from({ length: Math.max(1, this.lines()) }, (_, index) => index);
  }
}
