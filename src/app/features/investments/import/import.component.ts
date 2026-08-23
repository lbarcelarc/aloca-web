import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AssetClass } from '../../../core/models/portfolio.models';
import {
  ColumnMapping,
  ImportBatch,
  ImportPreview,
  ImportResult,
  MappableField,
  NoteCostInput,
} from '../../../core/models/import.models';
import { ImportsService, MAX_IMPORT_BYTES } from '../../../core/services/imports.service';
import { CardComponent } from '../../../shared/components/card.component';
import { ButtonDirective } from '../../../shared/directives/button.directive';
import { BadgeDirective } from '../../../shared/directives/badge.directive';
import { DataTableDirective } from '../../../shared/directives/data-table.directive';
import { MoneyPipe } from '../../../shared/pipes/money.pipe';
import { QuantityPipe } from '../../../shared/pipes/quantity.pipe';
import { ASSET_CLASSES } from '../../../shared/format/asset-class';

/** Os campos que a tela deixa remapear, na ordem em que aparecem no arquivo. */
const MAPPABLE: { field: MappableField; label: string; hint: string }[] = [
  { field: 'date', label: 'Data do negócio', hint: 'Obrigatória.' },
  { field: 'side', label: 'Compra ou venda', hint: 'Obrigatória.' },
  { field: 'ticker', label: 'Código do ativo', hint: 'Obrigatória.' },
  { field: 'quantity', label: 'Quantidade', hint: 'Obrigatória.' },
  { field: 'unitPrice', label: 'Preço unitário', hint: 'Obrigatória.' },
  { field: 'institution', label: 'Corretora', hint: 'Obrigatória.' },
  { field: 'market', label: 'Mercado', hint: 'Opcional: separa fracionário.' },
  {
    field: 'fees',
    label: 'Taxa por negócio',
    hint: 'Opcional, e raro: a B3 não traz. Mapeada, a nota de corretagem é recusada.',
  },
];

/**
 * Importação do relatório de negociação da B3.
 *
 * TRÊS ETAPAS, e a do meio é a que justifica a tela: conferir antes de
 * gravar. O preview não persiste nada, e o que ele mostra — quantidade e
 * preço médio resultantes por ativo — é para ser comparado com o extrato da
 * corretora ANTES de confirmar. Divergência ali é o sinal de que falta um
 * evento corporativo, que o arquivo da B3 não lista.
 *
 * A API é STATELESS entre as etapas: o arquivo vai duas vezes, e o
 * `fileHash` do preview é o que garante que o lote gravado é o conferido.
 * Por isso o `File` fica em memória aqui.
 *
 * O caminho da falha de detecção é parte do fluxo normal, não um beco: quando
 * a API responde 400 por não achar as colunas, ela devolve os cabeçalhos do
 * arquivo, e a tela abre o remapeamento em vez de só mostrar o erro.
 */
@Component({
  selector: 'app-import',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    CardComponent,
    ButtonDirective,
    BadgeDirective,
    DataTableDirective,
    MoneyPipe,
    QuantityPipe,
  ],
  templateUrl: './import.component.html',
  styleUrl: './import.component.scss',
})
export class ImportComponent {
  private readonly service = inject(ImportsService);

  protected readonly assetClasses = ASSET_CLASSES;
  protected readonly mappable = MAPPABLE;

  /** O arquivo escolhido, mantido entre conferir e confirmar. */
  protected readonly file = signal<File | null>(null);
  protected readonly preview = signal<ImportPreview | null>(null);
  protected readonly result = signal<ImportResult | null>(null);
  protected readonly batches = signal<ImportBatch[]>([]);

  protected readonly busy = signal(false);
  protected readonly error = signal('');

  /** Cabeçalhos devolvidos pelo 400 de detecção — abre o remapeamento. */
  protected readonly headers = signal<string[]>([]);
  protected readonly missing = signal<MappableField[]>([]);
  protected readonly mapping = signal<ColumnMapping>({});
  protected readonly remapping = signal(false);

  /** Correções que o usuário faz sobre o preview, antes de confirmar. */
  protected readonly classOverrides = signal<Record<string, AssetClass>>({});
  protected readonly notes = signal<NoteCostInput[]>([]);

  protected readonly acknowledged = signal(false);

  protected readonly step = computed<'arquivo' | 'conferencia' | 'pronto'>(() => {
    if (this.result()) return 'pronto';
    return this.preview() ? 'conferencia' : 'arquivo';
  });

  constructor() {
    this.loadBatches();
  }

  protected loadBatches(): void {
    this.service.list().subscribe({
      next: (batches) => this.batches.set(batches),
      error: () => undefined,
    });
  }

  protected choose(event: Event): void {
    const input = event.target as HTMLInputElement;
    const chosen = input.files?.[0] ?? null;
    this.error.set('');
    this.result.set(null);
    this.preview.set(null);
    this.acknowledged.set(false);

    if (!chosen) {
      this.file.set(null);
      return;
    }
    // O limite é checado ANTES de subir: 2 MB de upload para receber 413 de
    // volta é gastar a espera de quem já está num arquivo grande.
    if (chosen.size > MAX_IMPORT_BYTES) {
      this.file.set(null);
      this.error.set(
        `O arquivo tem ${formatMb(chosen.size)} e o limite é 2 MB. ` +
          'Exporte um período menor no site da B3 e importe em partes — os lotes se somam.',
      );
      return;
    }
    this.file.set(chosen);
  }

  protected confer(): void {
    const file = this.file();
    if (!file || this.busy()) return;

    this.busy.set(true);
    this.error.set('');
    this.service
      .preview(file, {
        ...(this.remapping() ? { columnMapping: this.mapping() } : {}),
        ...(Object.keys(this.classOverrides()).length
          ? { assetClasses: this.classOverrides() }
          : {}),
        ...(this.notes().length ? { noteCosts: this.notes() } : {}),
      })
      .subscribe({
        next: (preview) => {
          this.busy.set(false);
          this.preview.set(preview);
          this.headers.set(preview.headers);
          this.mapping.set(preview.columnMapping);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.describe(error);
        },
      });
  }

  protected confirm(): void {
    const file = this.file();
    const preview = this.preview();
    if (!file || !preview || !this.acknowledged() || this.busy()) return;

    this.busy.set(true);
    this.error.set('');
    this.service
      .confirm(file, preview.fileHash, {
        ...(this.remapping() ? { columnMapping: this.mapping() } : {}),
        ...(Object.keys(this.classOverrides()).length
          ? { assetClasses: this.classOverrides() }
          : {}),
        ...(this.notes().length ? { noteCosts: this.notes() } : {}),
      })
      .subscribe({
        next: (result) => {
          this.busy.set(false);
          this.result.set(result);
          this.preview.set(null);
          this.loadBatches();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.describe(error);
        },
      });
  }

  protected undo(batch: ImportBatch): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.service.undo(batch.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.result.set(null);
        this.loadBatches();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.describe(error);
      },
    });
  }

  protected restart(): void {
    this.file.set(null);
    this.preview.set(null);
    this.result.set(null);
    this.error.set('');
    this.remapping.set(false);
    this.mapping.set({});
    this.classOverrides.set({});
    this.notes.set([]);
    this.acknowledged.set(false);
  }

  protected setMapping(field: MappableField, header: string): void {
    this.mapping.update((current) => ({ ...current, [field]: header || undefined }));
  }

  protected setClass(ticker: string, value: string): void {
    this.classOverrides.update((current) => ({ ...current, [ticker]: value as AssetClass }));
  }

  protected addNote(): void {
    this.notes.update((current) => [...current, { date: '', institution: '', total: '' }]);
  }

  protected updateNote(index: number, patch: Partial<NoteCostInput>): void {
    this.notes.update((current) =>
      current.map((note, position) => (position === index ? { ...note, ...patch } : note)),
    );
  }

  protected removeNote(index: number): void {
    this.notes.update((current) => current.filter((_, position) => position !== index));
  }

  /** Notas preenchidas o bastante para irem no envio. */
  protected readonly usableNotes = computed(() =>
    this.notes().filter((note) => note.date && note.total),
  );

  /**
   * Traduz a recusa da API. O 400 de detecção é o caso especial: ele traz os
   * cabeçalhos do arquivo, e em vez de virar mensagem de erro abre o
   * remapeamento — é o único caminho que o usuário tem para um arquivo cujo
   * cabeçalho a heurística não reconheceu.
   */
  private describe(error: unknown): void {
    if (!(error instanceof HttpErrorResponse)) {
      this.error.set('Não foi possível falar com a API.');
      return;
    }

    const body = (error.error ?? {}) as {
      message?: string | string[];
      headers?: string[];
      missingFields?: MappableField[];
    };
    const message = Array.isArray(body.message) ? body.message[0] : body.message;

    if (error.status === 400 && body.headers?.length) {
      this.headers.set(body.headers);
      this.missing.set(body.missingFields ?? []);
      this.remapping.set(true);
      this.error.set(
        'Não reconheci as colunas deste arquivo. Aponte cada campo abaixo e confira de novo.',
      );
      return;
    }

    if (error.status === 413) {
      this.error.set(
        'Arquivo acima de 2 MB. Exporte um período menor no site da B3 e importe em partes — os lotes se somam.',
      );
      return;
    }

    if (error.status === 409) {
      this.error.set(
        message ?? 'Este arquivo já foi importado. Desfaça o lote anterior antes de repetir.',
      );
      return;
    }

    this.error.set(message ?? 'A API recusou a importação.');
  }
}

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
