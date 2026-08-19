import { AfterViewInit, Directive, ElementRef, inject } from '@angular/core';

/**
 * Tabela densa que vira lista de cartões no mobile.
 *
 * A diretiva copia o texto de cada `<th>` para o atributo `data-label` da
 * célula correspondente; o CSS usa esse atributo como rótulo quando a tabela
 * colapsa. O ganho é não ter que repetir o rótulo em cada `<td>` do app —
 * a fonte do rótulo continua sendo o cabeçalho, e as duas não podem
 * divergir.
 *
 * Por que não scroll horizontal: numa tabela de operações com sete colunas, o
 * scroll esconde justamente a coluna de valor, que é a que importa, e obriga
 * a arrastar para ler cada linha.
 */
@Directive({
  selector: 'table[appDataTable]',
  host: { class: 'ui-table' },
})
export class DataTableDirective implements AfterViewInit {
  private readonly host = inject<ElementRef<HTMLTableElement>>(ElementRef);

  ngAfterViewInit(): void {
    this.label();
  }

  /** Repassa os rótulos; idempotente, pode ser chamada de novo após render. */
  label(): void {
    const table = this.host.nativeElement;
    const headers = [...table.querySelectorAll('thead th')].map((th) =>
      (th.textContent ?? '').trim(),
    );
    if (headers.length === 0) return;

    for (const row of table.querySelectorAll('tbody tr')) {
      [...row.children].forEach((cell, index) => {
        const label = headers[index];
        if (label && !cell.hasAttribute('data-label')) {
          cell.setAttribute('data-label', label);
        }
      });
    }
  }
}
