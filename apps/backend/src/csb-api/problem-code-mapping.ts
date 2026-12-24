import { Logger } from '@nestjs/common';

const logger = new Logger('ProblemCodeMapping');

/**
 * Normalizes a plain-english name for matching: trims whitespace and
 * case-folds. This is intentionally minimal (per the plan, "trim + case-fold
 * at minimum") — it does not attempt fuzzy matching or punctuation
 * normalization, so near-miss names (e.g. differing punctuation) will not
 * match and will be reported as unmatched by the caller.
 */
function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Builds a mapping from Open311 numeric problem codes to CSV text problem
 * codes, by matching on `plain_english_name` (trim + case-fold). `rows` is
 * the CSV-era (problemCode, plainEnglishName) history; the map this returns
 * is keyed by the *numeric* code (as it arrives from the API) and maps to the
 * matching CSV text code.
 *
 * This function does not itself decide what to do with an unmatched numeric
 * code — that's the caller's job (see csb-sync.service.ts's enrichRecord),
 * because only the caller has the context (which record, which sync run) to
 * produce a useful descriptive log. Pass numericRows (the Open311 codes with
 * their plain_english_name) separately; buildProblemCodeMap only needs the
 * CSV side to build the lookup table.
 */
export function buildProblemCodeMap(
  rows: { problemCode: string; plainEnglishName: string }[],
): Map<string, string> {
  const byName = new Map<string, string>();
  for (const row of rows) {
    if (!row.plainEnglishName) continue;
    const key = normalizeName(row.plainEnglishName);
    // First match wins; later CSV rows with the same name but a different
    // code (if any) are not overwritten, since §4 of the PRD treats the CSV
    // history as the authoritative target format.
    if (!byName.has(key)) {
      byName.set(key, row.problemCode);
    }
  }
  return byName;
}

/**
 * Resolves a single numeric problem code + its plain-english name against a
 * CSV code map built by buildProblemCodeMap(). Returns the matching CSV text
 * code, or the original numeric code unchanged if no match is found. Logs a
 * warning (with the numeric code and the name that failed to match) on a
 * miss, per CLAUDE.md's "no silent drops, descriptive error context" rule —
 * this is the single call site responsible for that logging, so every caller
 * (sync, backfill) gets consistent log output.
 */
export function resolveProblemCode(
  numericCode: string,
  plainEnglishName: string | null | undefined,
  csvCodeByName: Map<string, string>,
): string {
  if (plainEnglishName) {
    const match = csvCodeByName.get(normalizeName(plainEnglishName));
    if (match) return match;
  }
  logger.warn(
    `No CSV problem-code match for numeric code "${numericCode}" ` +
      `(plain_english_name: ${plainEnglishName ? `"${plainEnglishName}"` : 'null'}) — keeping numeric code as-is`,
  );
  return numericCode;
}

/**
 * Builds a mapping from (post-mapping, CSV-text-form) problem code to its
 * associated group name, from the CSV history's `(problem_code, group_name)`
 * pairs. A code with exactly one distinct associated group maps to it. A
 * code historically associated with more than one distinct group maps
 * explicitly to `null` — the PRD requires this (the one ambiguous code is
 * "left null rather than guessed"), not silently dropped from the map, so
 * callers can distinguish "no group history" (key absent) from "ambiguous,
 * deliberately null" (key present, value null).
 */
export function buildGroupMap(
  rows: { problemCode: string; groupName: string }[],
): Map<string, string | null> {
  const groupsByCode = new Map<string, Set<string>>();
  for (const row of rows) {
    if (!row.problemCode || !row.groupName) continue;
    const set = groupsByCode.get(row.problemCode) ?? new Set<string>();
    set.add(row.groupName);
    groupsByCode.set(row.problemCode, set);
  }

  const result = new Map<string, string | null>();
  for (const [code, groups] of groupsByCode) {
    if (groups.size === 1) {
      result.set(code, [...groups][0]);
    } else {
      result.set(code, null);
    }
  }
  return result;
}
