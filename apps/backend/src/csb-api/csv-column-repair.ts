import type Database from 'better-sqlite3';

/**
 * Columns that only exist in the CSV exports — the Open311 API never supplies
 * them. Before the sync switched to ON CONFLICT DO UPDATE, its INSERT OR REPLACE
 * nulled all of these whenever it re-fetched a CSV-ingested request.
 * Maps CSV header → DB column.
 */
export const CSV_ONLY_COLUMNS: Record<string, string> = {
  CALLERTYPE: 'caller_type',
  CITY: 'city',
  DATECANCELLED: 'date_cancelled',
  DATEINVTDONE: 'date_invt_done',
  EXPLANATION: 'explanation',
  GRANDPARENT_ID: 'grandparent_id',
  GRANDPARENT_NODE: 'grandparent_node',
  GROUP: 'group_name',
  PARENT_ID: 'parent_id',
  PARENT_NODE: 'parent_node',
  PROBADDTYPE: 'prob_add_type',
  PROBLEMSID: 'problems_id',
  WARD: 'ward',
};

export interface CsvColumnRepairResult {
  /** CSV records examined. */
  examined: number;
  /** Rows where at least one null CSV-only column was filled in. */
  repaired: number;
  /** CSV records with no REQUESTID, skipped. */
  skippedNoId: number;
}

/**
 * Fills null CSV-only columns from the original CSV records. Only columns that
 * are currently NULL are written (COALESCE), so a value already in the DB is
 * never overwritten, and API-sourced columns (status, dates, address, ...)
 * aren't touched at all. Safe to run repeatedly.
 */
export function repairCsvOnlyColumns(
  db: Database.Database,
  csvRecords: Iterable<Record<string, string | undefined>>,
): CsvColumnRepairResult {
  const dbColumns = Object.values(CSV_ONLY_COLUMNS);
  const stmt = db.prepare(`
    UPDATE csb_requests SET
      ${dbColumns.map((col) => `${col} = COALESCE(${col}, @${col})`).join(',\n      ')}
    WHERE request_id = @request_id
      AND (${dbColumns.map((col) => `(${col} IS NULL AND @${col} IS NOT NULL)`).join(' OR ')})
  `);

  const result: CsvColumnRepairResult = { examined: 0, repaired: 0, skippedNoId: 0 };

  const run = db.transaction(() => {
    for (const record of csvRecords) {
      result.examined++;
      const requestId = record['REQUESTID']?.trim();
      if (!requestId) {
        result.skippedNoId++;
        continue;
      }

      const params: Record<string, string | null> = { request_id: requestId };
      for (const [csvColumn, dbColumn] of Object.entries(CSV_ONLY_COLUMNS)) {
        const raw = record[csvColumn]?.trim();
        params[dbColumn] = raw ? raw : null;
      }

      result.repaired += stmt.run(params).changes;
    }
  });
  run();

  return result;
}
