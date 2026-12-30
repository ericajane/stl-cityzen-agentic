/**
 * Backfills ward, group_name and problem_code for existing rows (DATA-1):
 * - fills `ward` only where currently null and coordinates exist, via
 *   point-in-polygon lookup against the ward boundary shapefile;
 * - remaps `problem_code` only where the numeric Open311 code has an
 *   available CSV-text mapping (by plain_english_name);
 * - fills `group_name` only where null and a group is derivable from the
 *   (possibly-remapped) problem code.
 * Never overwrites an existing value in any of the three columns. Safe to
 * run more than once — see the doc comment on repairWardGroupAndCode() for
 * the idempotency reasoning.
 *
 * Usage:
 *   npx nx run backend:repair-ward-group-code
 *
 * DB path comes from DB_PATH (default: data/csb.db). The ward shapefile
 * directory comes from WARDS_DIR (default: data/wards), same as
 * WardLookupService — if the shapefile isn't present, the ward-filling step
 * will fill nothing (graceful no-op), but problem-code remapping and group
 * filling still run.
 */
import Database from 'better-sqlite3';
import { join } from 'path';
import { WardLookupService } from '../apps/backend/src/wards/ward-lookup.service';
import { buildProblemCodeMap, buildGroupMap } from '../apps/backend/src/csb-api/problem-code-mapping';
import { repairWardGroupAndCode } from '../apps/backend/src/csb-api/ward-group-code-repair';

// __dirname = <workspace>/tools — resolve defaults relative to workspace root
const WORKSPACE_ROOT = join(__dirname, '..');
const DB_PATH = process.env['DB_PATH'] ?? join(WORKSPACE_ROOT, 'data', 'csb.db');

function buildCodeMaps(db: Database.Database) {
  const nameRows = db
    .prepare(
      `SELECT DISTINCT problem_code AS problemCode, plain_english_name AS plainEnglishName
       FROM csb_requests
       WHERE problem_code IS NOT NULL AND problem_code != ''
         AND plain_english_name IS NOT NULL AND plain_english_name != ''`,
    )
    .all() as { problemCode: string; plainEnglishName: string }[];
  const problemCodeMap = buildProblemCodeMap(nameRows);

  const groupRows = db
    .prepare(
      `SELECT DISTINCT problem_code AS problemCode, group_name AS groupName
       FROM csb_requests
       WHERE problem_code IS NOT NULL AND problem_code != ''
         AND group_name IS NOT NULL AND group_name != ''`,
    )
    .all() as { problemCode: string; groupName: string }[];
  const groupMap = buildGroupMap(groupRows);

  return { problemCodeMap, groupMap };
}

function main() {
  const db = new Database(DB_PATH);
  console.log(`Repairing ward, group_name, problem_code in ${DB_PATH}`);

  const wardLookup = new WardLookupService();
  wardLookup.onModuleInit();

  const { problemCodeMap, groupMap } = buildCodeMaps(db);

  const start = Date.now();
  const result = repairWardGroupAndCode(db, wardLookup, problemCodeMap, groupMap);
  const durationMs = Date.now() - start;

  console.log(`Done at ${new Date().toISOString()} (${durationMs}ms):`);
  console.log(`  ward:         ${result.wardFilled} filled / ${result.wardCandidates} candidates`);
  console.log(`  problem_code: ${result.codeRemapped} remapped / ${result.codeCandidates} candidates`);
  console.log(`  group_name:   ${result.groupFilled} filled / ${result.groupCandidates} candidates`);
  console.log(`  total distinct rows touched: ${result.totalRowsTouched}`);

  db.close();
}

main();
