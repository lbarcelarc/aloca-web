import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { DataTableDirective } from './data-table.directive';

@Component({
  imports: [DataTableDirective],
  template: `
    <table appDataTable>
      <thead>
        <tr>
          <th>Ativo</th>
          <th>Custodiante</th>
          <th class="numeric">Quantidade</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>PETR4</td>
          <td>XP</td>
          <td class="numeric">100</td>
        </tr>
      </tbody>
    </table>
  `,
})
class HostComponent {}

describe('DataTableDirective', () => {
  it('copia o rótulo do cabeçalho para cada célula', () => {
    // É o que permite a tabela virar cartão no mobile sem repetir o rótulo
    // em cada td do app — e sem que rótulo e cabeçalho possam divergir.
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    const cells = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody td')].map(
      (cell) => cell.getAttribute('data-label'),
    );

    expect(cells).toEqual(['Ativo', 'Custodiante', 'Quantidade']);
  });

  it('marca a tabela com a classe do design system', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('table')?.className).toContain(
      'ui-table',
    );
  });
});
