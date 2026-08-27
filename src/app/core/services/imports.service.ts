import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AssetClass } from '../models/portfolio.models';
import {
  ColumnMapping,
  ImportSource,
  ImportBatch,
  ImportPreview,
  ImportResult,
  NoteCostInput,
} from '../models/import.models';

/** O que a tela ajusta entre conferir e confirmar. */
export interface ImportOptions {
  columnMapping?: ColumnMapping;
  assetClasses?: Record<string, AssetClass>;
  /**
   * Chave: a grafia EXATA da instituição no arquivo (a API compara sensível a
   * maiúsculas). Valor: o id INTEIRO da corretora existente.
   */
  custodianIds?: Record<string, number>;
  noteCosts?: NoteCostInput[];
}

/** 2 MB — o mesmo limite do multer na API, checado antes de subir o arquivo. */
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

/**
 * Importação do CSV de negociação da B3.
 *
 * A API é STATELESS entre conferir e confirmar: o arquivo é enviado duas
 * vezes, e o `fileHash` do preview é o que garante que o lote gravado é o
 * mesmo que foi conferido na tela. Por isso o componente segura o `File` em
 * memória entre as etapas — não há "sessão de importação" do outro lado.
 *
 * Tudo vai em `multipart/form-data`, e os campos compostos vão como JSON em
 * string, que é o que a API espera (ela desserializa no DTO).
 */
@Injectable({ providedIn: 'root' })
export class ImportsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/imports`;

  /** Confere sem gravar nada. */
  preview(file: File, options: ImportOptions = {}): Observable<ImportPreview> {
    return this.http.post<ImportPreview>(`${this.url}/b3/preview`, this.body(file, options));
  }

  /**
   * Grava o lote. `acknowledgedWarnings` é obrigatório e a API recusa sem ele
   * — aviso que não bloqueia é decoração, e o aviso aqui é o de que eventos
   * corporativos não vêm no arquivo.
   */
  confirm(file: File, fileHash: string, options: ImportOptions = {}): Observable<ImportResult> {
    const body = this.body(file, options);
    body.set('fileHash', fileHash);
    body.set('acknowledgedWarnings', 'true');
    return this.http.post<ImportResult>(`${this.url}/b3/confirm`, body);
  }

  /**
   * Lotes importados. `source` recorta por origem — hoje só existe
   * `B3_NEGOTIATION`, e o filtro está aqui porque a lista é o lugar de onde
   * se desfaz um lote: com mais de uma origem, misturar tudo faria procurar.
   */
  list(source?: ImportSource): Observable<ImportBatch[]> {
    const params = source ? new HttpParams().set('source', source) : new HttpParams();
    return this.http.get<ImportBatch[]>(this.url, { params });
  }

  /** Desfaz o lote inteiro: as operações criadas por ele somem juntas. */
  undo(batchId: number): Observable<unknown> {
    return this.http.delete(`${this.url}/${batchId}`);
  }

  private body(file: File, options: ImportOptions): FormData {
    const body = new FormData();
    body.set('file', file, file.name);
    // JSON em string: em multipart todo campo chega como texto, e a API
    // desserializa no DTO. Mandar objeto aqui viraria "[object Object]".
    if (options.columnMapping) {
      body.set('columnMapping', JSON.stringify(options.columnMapping));
    }
    if (options.assetClasses) body.set('assetClasses', JSON.stringify(options.assetClasses));
    if (options.custodianIds) body.set('custodianIds', JSON.stringify(options.custodianIds));
    if (options.noteCosts?.length) body.set('noteCosts', JSON.stringify(options.noteCosts));
    return body;
  }
}
