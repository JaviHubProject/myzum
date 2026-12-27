import { cvSheet, flatPdf } from '@myzum/shared';
import type { CvSheet } from '@myzum/shared';

/**
 * El CV de una página, en su propio almacenamiento (ADR 0036): una imagen por hoja y su texto. El PDF
 * no se guarda: se monta al descargarlo, así que nunca se sirve un archivo que haya subido nadie.
 */
export class CvStore {
  readonly #sql: SqlStorage;
  constructor(sql: SqlStorage) {
    this.#sql = sql;
  }

  /** Cambia el CV entero. Todo o nada: el Durable Object lo guarda en una sola escritura. */
  set(sheets: readonly { sheet: CvSheet; jpeg: ArrayBuffer }[]): void {
    this.#sql.exec(`
      CREATE TABLE IF NOT EXISTS cv_sheets (
        n INTEGER PRIMARY KEY CHECK (n BETWEEN 1 AND 4),
        sheet TEXT NOT NULL,
        jpeg BLOB NOT NULL
      ) STRICT
    `);
    this.clear();
    sheets.forEach(({ sheet, jpeg }, i) => {
      this.#sql.exec(
        'INSERT INTO cv_sheets (n, sheet, jpeg) VALUES (?, ?, ?)',
        i + 1,
        JSON.stringify(sheet),
        jpeg,
      );
    });
  }

  clear(): void {
    if (this.#exists()) this.#sql.exec('DELETE FROM cv_sheets');
  }

  /** Hojas que tiene, o 0 si no hay CV. */
  get pages(): number {
    if (!this.#exists()) return 0;
    return this.#sql.exec<{ n: number }>('SELECT count(*) AS n FROM cv_sheets').one().n;
  }

  image(n: number): ArrayBuffer | null {
    if (!this.#exists()) return null;
    const [row] = this.#sql
      .exec<{ jpeg: ArrayBuffer }>('SELECT jpeg FROM cv_sheets WHERE n = ?', n)
      .toArray();
    return row?.jpeg ?? null;
  }

  pdf(): Uint8Array<ArrayBuffer> | null {
    if (!this.#exists()) return null;
    const rows = this.#sql
      .exec<{ sheet: string; jpeg: ArrayBuffer }>('SELECT sheet, jpeg FROM cv_sheets ORDER BY n')
      .toArray();
    if (!rows.length) return null;
    return flatPdf(
      rows.map((r) => ({
        ...cvSheet.parse(JSON.parse(r.sheet)),
        jpeg: new Uint8Array(r.jpeg),
      })),
    );
  }

  #exists(): boolean {
    return (
      this.#sql
        .exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'cv_sheets'")
        .toArray().length > 0
    );
  }
}
