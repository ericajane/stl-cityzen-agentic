/**
 * Restores CSV-only columns (ward, group_name, caller_type, ...) that the old
 * sync's INSERT OR REPLACE wiped when it re-fetched CSV-ingested requests.
 * Only fills columns that are currently NULL; never overwrites existing values
 * or API-sourced columns. Safe to run more than once.
 *
 * Usage:
 *   npx nx run backend:repair-csv-columns
 *
 * Paths come from DB_PATH and CSV_DIR (defaults: data/csb.db, data/csb).
 */
import Database from 'better-sqlite3';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { parse } from 'csv-parse/sync';
import { repairCsvOnlyColumns } from '../apps/backend/src/csb-api/csv-column-repair';

// __dirname = <workspace>/tools — resolve defaults relative to workspace root
const WORKSPACE_ROOT = join(__dirname, '..');
const DB_PATH = process.env['DB_PATH'] ?? join(WORKSPACE_ROOT, 'data', 'csb.db');
const CSV_DIR = process.env['CSV_DIR'] ?? join(WORKSPACE_ROOT, 'data', 'csb');

function main() {
  let files: string[];
  try {
    files = readdirSync(CSV_DIR).filter((f) => f.toLowerCase().endsWith('.csv')).sort();
  } catch (err) {
    console.error(`Cannot read CSV directory ${CSV_DIR}: ${err instanceof Error ? err.message : err}`);
    process.exit(1);
  }
  if (files.length === 0) {
    console.error(`No CSV files found in ${CSV_DIR}; nothing to repair`);
    process.exit(1);
  }

  const db = new Database(DB_PATH);
  console.log(`Repairing CSV-only columns in ${DB_PATH} from ${CSV_DIR}`);

  let totalRepaired = 0;
  for (const file of files) {
    const records = parse(readFileSync(join(CSV_DIR, file)), {
      columns: true,
      skip_empty_lines: true,
      relax_column_count: true,
    }) as Record<string, string>[];

    const result = repairCsvOnlyColumns(db, records);
    totalRepaired += result.repaired;
    console.log(
      `  ${new Date().toISOString()} ${file}: examined ${result.examined}, ` +
        `repaired ${result.repaired} rows, skipped ${result.skippedNoId} without REQUESTID`,
    );
  }

  console.log(`Done at ${new Date().toISOString()}: repaired ${totalRepaired} rows in csb_requests.`);
  db.close();
}

main();
