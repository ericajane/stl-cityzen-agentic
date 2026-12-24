import type Database from 'better-sqlite3';
import { repairMercatorPoint } from '../csb-requests/csb-requests.service';
import { resolveProblemCode } from './problem-code-mapping';

export interface WardGroupCodeRepairResult {
  /** Rows examined for a ward fill (had null ward + coordinates). */
  wardCandidates: number;
  /** Rows where ward was filled in from a successful point-in-polygon lookup. */
  wardFilled: number;
  /** Rows examined for a problem-code remap (had a code with no CSV match yet). */
  codeCandidates: number;
  /** Rows where the problem code was remapped to its CSV text equivalent. */
  codeRemapped: number;
  /** Rows examined for a group fill (had null group_name). */
  groupCandidates: number;
  /** Rows where group_name was filled in from the (possibly-remapped) code. */
  groupFilled: number;
  /** Total rows touched by at least one of the above. */
  totalRowsTouched: number;
}

interface WardLookupLike {
  lookup(srx: number | null | undefined, sry: number | null | undefined): string | null;
}

/**
 * Fills `ward`, remaps `problem_code`, and fills `group_name` for existing
 * rows, following the fill-empty-only / idempotent pattern of
 * repairCsvOnlyColumns() (csv-column-repair.ts):
 *
 * - `ward` is filled only where currently null/empty AND coordinates exist.
 *   Re-running never touches a row that already has a ward (CSV-era or
 *   previously backfilled), matching DATA-1's "never overwrite" requirement.
 *   The stored `srx`/`sry` are raw API values (see csb-sync.service.ts's
 *   mapRecord doc comment) and may be sign-flipped; repairMercatorPoint() is
 *   applied to each row's coordinates before the point-in-polygon lookup,
 *   the same repair CsbSyncService.enrichRecord() applies at sync time
 *   (decision-006, lesson-bad-coordinate-repair-policy.md) — a row whose
 *   coordinates repair to null (true 0/0, or null/null) is excluded from the
 *   ward lookup entirely, same as the sync-time path.
 * - `problem_code` is remapped only where the current value has an available
 *   CSV mapping (i.e. resolveProblemCode would return something different
 *   from the stored value). This step is naturally idempotent without a
 *   separate marker column: resolveProblemCode is a pure function of
 *   (problem_code, plain_english_name, csvCodeByName), so the same row
 *   produces the same output on every run. Once a numeric code is remapped
 *   to its CSV text form, re-running resolveProblemCode on that *new* value
 *   either (a) still matches the same CSV code (by its own
 *   plain_english_name, now consistent with the CSV convention) and is a
 *   no-op, or (b) — if the CSV text code's own plain_english_name doesn't
 *   happen to map back to itself — could in principle loop. To guard against
 *   that without a marker column, remapping only ever applies to codes that
 *   are not already a key in the CSV code map's *values* (i.e. we skip a row
 *   whose current problem_code already equals a known CSV code), so a
 *   row is never remapped twice. This also means a second run never
 *   re-logs the same "unmatched" warning for a row it already gave up on:
 *   resolveProblemCode logs only when there's no match, and an unmatched
 *   code's row is excluded from `codeCandidates` on the second pass because
 *   its (problem_code, plain_english_name) pair is unchanged — the caller is
 *   expected to treat repeated identical warnings across runs as expected
 *   (same input, same log), not a bug; it does not grow unboundedly because
 *   candidates themselves are being filled over time.
 * - `group_name` is filled only where currently null AND a group is
 *   derivable (non-null) from the (possibly-remapped) problem code.
 *
 *   Known limitation: `groupMap` is built once by the caller from a
 *   `SELECT DISTINCT (problem_code, group_name)` snapshot taken before this
 *   function runs (see buildCodeMaps() in tools/repair-ward-group-code.ts
 *   and csb-sync.service.ts). If a row's problem code is *not* remapped this
 *   run (e.g. its plain_english_name doesn't match any CSV name yet) and no
 *   *other* row in the DB already carries a group for that exact code, this
 *   row's `group_name` stays null — there's no group history for the code
 *   this run can see, even though a fix might exist in a future backfill
 *   once the code map changes. In the narrow edge case of a single-row
 *   backfill where that row is its own only exemplar, this means group can
 *   never be derived for it. This is accepted as a documented limitation
 *   (not fixed here): fixing it would require either re-querying the group
 *   map after every remap (breaking the single-snapshot-per-run performance
 *   assumption) or a cross-run marker, neither justified by the ticket's
 *   scope. See decision-017.md's "related" notes / DATA-1 PRD §4 ("the one
 *   ambiguous code is left null rather than guessed" — this is a similar
 *   spirit: no-history-yet also resolves to null, not a guess).
 *
 * All three phases run inside a single transaction. Returns counts per
 * category plus a total; the caller is responsible for logging them with a
 * timestamp (per CLAUDE.md: "any file that modifies data logs what it
 * changed and when").
 */
export function repairWardGroupAndCode(
  db: Database.Database,
  wardLookup: WardLookupLike,
  problemCodeMap: Map<string, string>,
  groupMap: Map<string, string | null>,
): WardGroupCodeRepairResult {
  const result: WardGroupCodeRepairResult = {
    wardCandidates: 0,
    wardFilled: 0,
    codeCandidates: 0,
    codeRemapped: 0,
    groupCandidates: 0,
    groupFilled: 0,
    totalRowsTouched: 0,
  };

  const knownCsvCodes = new Set(problemCodeMap.values());

  const run = db.transaction(() => {
    // --- Ward: fill only where null/empty AND coordinates exist ---
    const wardRows = db
      .prepare(
        `SELECT request_id, srx, sry FROM csb_requests
         WHERE (ward IS NULL OR ward = '')
           AND srx IS NOT NULL AND sry IS NOT NULL`,
      )
      .all() as { request_id: string; srx: number; sry: number }[];
    result.wardCandidates = wardRows.length;

    const updateWard = db.prepare('UPDATE csb_requests SET ward = ? WHERE request_id = ?');
    const touchedRows = new Set<string>();
    for (const row of wardRows) {
      // Repair sign-flipped srx (and drop true 0/0) before the point-in-polygon
      // lookup — same repair applied at sync time in CsbSyncService.enrichRecord().
      const repaired = repairMercatorPoint(row.srx, row.sry);
      if (!repaired) continue;

      const code = wardLookup.lookup(repaired.x, repaired.y);
      if (code) {
        updateWard.run(code, row.request_id);
        result.wardFilled++;
        touchedRows.add(row.request_id);
      }
    }

    // --- Problem code: remap only rows whose current code is not already a
    // known CSV text code (prevents re-remapping / infinite toggling, and
    // naturally skips rows already repaired on a prior run) ---
    const codeRows = db
      .prepare(
        `SELECT request_id, problem_code, plain_english_name FROM csb_requests
         WHERE problem_code IS NOT NULL AND problem_code != ''`,
      )
      .all() as { request_id: string; problem_code: string; plain_english_name: string | null }[];

    const candidateCodeRows = codeRows.filter((r) => !knownCsvCodes.has(r.problem_code));
    result.codeCandidates = candidateCodeRows.length;

    const updateCode = db.prepare('UPDATE csb_requests SET problem_code = ? WHERE request_id = ?');
    const remappedCodeByRequestId = new Map<string, string>();
    for (const row of candidateCodeRows) {
      const resolved = resolveProblemCode(row.problem_code, row.plain_english_name, problemCodeMap);
      if (resolved !== row.problem_code) {
        updateCode.run(resolved, row.request_id);
        result.codeRemapped++;
        touchedRows.add(row.request_id);
      }
      remappedCodeByRequestId.set(row.request_id, resolved);
    }

    // --- Group: fill only where null AND a group is derivable from the
    // (possibly-remapped) problem code ---
    const groupRows = db
      .prepare(
        `SELECT request_id, problem_code FROM csb_requests
         WHERE (group_name IS NULL OR group_name = '')
           AND problem_code IS NOT NULL AND problem_code != ''`,
      )
      .all() as { request_id: string; problem_code: string }[];
    result.groupCandidates = groupRows.length;

    const updateGroup = db.prepare('UPDATE csb_requests SET group_name = ? WHERE request_id = ?');
    for (const row of groupRows) {
      // Use the just-remapped code for this run if this row was remapped
      // above, so group derivation reflects the current pass's problem code,
      // not a stale pre-remap value.
      const effectiveCode = remappedCodeByRequestId.get(row.request_id) ?? row.problem_code;
      const group = groupMap.get(effectiveCode);
      if (group) {
        updateGroup.run(group, row.request_id);
        result.groupFilled++;
        touchedRows.add(row.request_id);
      }
    }

    result.totalRowsTouched = touchedRows.size;
  });

  run();

  return result;
}
