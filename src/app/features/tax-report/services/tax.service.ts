import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AnnualTaxReport, MonthlyTaxReport } from '../../../core/models/tax.models';

/** Arquivo pronto para salvar, com o nome que a API mandou. */
export interface CsvDownload {
  blob: Blob;
  filename: string;
}

@Injectable({ providedIn: 'root' })
export class TaxService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/tax`;

  monthly(year: number, month: number): Observable<MonthlyTaxReport> {
    const params = new HttpParams().set('year', year).set('month', month);
    return this.http.get<MonthlyTaxReport>(`${this.url}/report/monthly`, { params });
  }

  annual(year: number): Observable<AnnualTaxReport> {
    const params = new HttpParams().set('year', year);
    return this.http.get<AnnualTaxReport>(`${this.url}/report/annual`, { params });
  }

  /**
   * O CSV exige o JWT, então não dá para apontar um link direto para a API:
   * a resposta vem como blob pelo interceptor de auth e o download é
   * disparado a partir dela. O nome do arquivo sai do `Content-Disposition`,
   * com o ano como fallback se o header não vier.
   */
  annualCsv(year: number): Observable<CsvDownload> {
    const params = new HttpParams().set('year', year);
    return this.http
      .get(`${this.url}/report/annual/csv`, { params, observe: 'response', responseType: 'blob' })
      .pipe(
        map((response) => ({
          blob: response.body ?? new Blob(),
          filename: filenameFrom(response.headers.get('content-disposition')) ?? `ir-${year}.csv`,
        })),
      );
  }
}

/** `attachment; filename="ir-2026.csv"` → `ir-2026.csv`. */
export function filenameFrom(disposition: string | null): string | null {
  if (!disposition) return null;
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  return match ? decodeURIComponent(match[1].trim()) : null;
}
