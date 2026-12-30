import type Database from 'better-sqlite3';

/**
 * Columns that only exist in the CSV exports — the Open311 API never
 * supplies them directly on a record. Before the sync switched to
 * ON CONFLICT DO UPDATE, its INSERT OR REPLACE nulled all of these whenever
 * it re-fetched a CSV-ingested request. Maps CSV header → DB column.
 *
 * `ward` and `group_name` were removed from this map (DATA-1): although the
 * CSV is still their original historical source, the API-sync path now
 * *computes* both values itself (via point-in-polygon ward lookup and the
 * problem-code→group mapping — see CsbSyncService.enrichRecord()) for every
 * API-sourced record, so they're no longer CSV-exclusive in the sense this
 * constant is meant to capture. Ownership of filling `ward`/`group_name` for
 * existing rows now belongs solely to the DATA-1 backfill tool
 * (ward-group-code-repair.ts / `npx nx run backend:repair-ward-group-code`),
 * not this one — see that file's doc comment for its fill rules.
 *
 * Ordering in practice: this tool (`repair-csv-columns`) is expected to run
 * first, as a one-time step against the original CSV export files, filling
 * in genuinely CSV-only columns (caller_type, city, explanation, ...) for
 * rows the old INSERT OR REPLACE sync nulled. `repair-ward-group-code` is
 * expected to run after (and routinely, as an ongoing backfill for
 * API-synced rows missing ward/group/problem-code) — but because both tools
 * are independently fill-empty-only and idempotent (COALESCE-style: each
 * only ever writes a currently-null column and is safe to re-run), running
 * them in the opposite order, or interleaved across multiple runs, produces
 * the same end state. Neither tool can "lose" to the other or double-write;
 * there is no race to resolve, only a recommended default order for when a
 * fresh CSV import is being repaired for the first time.
 */
export const CSV_ONLY_COLUMNS: Record<string, string> = {
  CALLERTYPE: 'caller_type',
  CITY: 'city',
  DATECANCELLED: 'date_cancelled',
  DATEINVTDONE: 'date_invt_done',
  EXPLANATION: 'explanation',
  GRANDPARENT_ID: 'grandparent_id',
  GRANDPARENT_NODE: 'grandparent_node',
  PARENT_ID: 'parent_id',
  PARENT_NODE: 'parent_node',
  PROBADDTYPE: 'prob_add_type',
  PROBLEMSID: 'problems_id',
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
 * never overwritten, and API-sourced columns (status, dates, address, ward,
 * group_name, ...) aren't touched at all. Safe to run repeatedly.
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
