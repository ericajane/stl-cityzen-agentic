import { Injectable, Logger, Inject, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import Database from 'better-sqlite3';
import { DATABASE_TOKEN } from '../database/database.module';
import { CsbApiService, Open311Request } from './csb-api.service';
import { NeighborhoodLookupService } from '../neighborhoods/neighborhood-lookup.service';
import { WardLookupService } from '../wards/ward-lookup.service';
import { repairMercatorPoint } from '../csb-requests/csb-requests.service';
import { buildProblemCodeMap, buildGroupMap, resolveProblemCode } from './problem-code-mapping';

export interface SyncResult {
  fetched: number;
  upserted: number;
  from: string;
  to: string;
  durationMs: number;
}

@Injectable()
export class CsbSyncService implements OnModuleInit {
  private readonly logger = new Logger(CsbSyncService.name);
  private syncing = false;

  /**
   * Problem-code and group lookup maps, built once from the DB's CSV-era
   * history rather than per-record. Populated lazily (on first use, or at
   * module init) and cached for the lifetime of the service; the DB's CSV
   * history doesn't change at runtime, so there's no need to rebuild these
   * on every sync.
   */
  private problemCodeMap: Map<string, string> | null = null;
  private groupMap: Map<string, string | null> | null = null;

  constructor(
    @Inject(DATABASE_TOKEN) private readonly db: Database.Database,
    private readonly apiService: CsbApiService,
    private readonly neighborhoodLookup: NeighborhoodLookupService,
    private readonly wardLookup: WardLookupService,
  ) {}

  onModuleInit(): void {
    this.buildCodeMaps();
  }

  /** Nightly sync at 2 AM local time */
  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async scheduledSync() {
    this.logger.log('Starting scheduled nightly sync…');
    const result = await this.sync();
    this.logger.log(
      `Scheduled sync complete — ${result.upserted} records upserted in ${result.durationMs}ms`,
    );
  }

  /**
   * Fetches records from the API and upserts them. By default it starts 1 day
   * before the newest record in the DB; pass `fromOverride` to re-sync from an
   * earlier date (e.g. to backfill a gap). Upserts make re-syncing safe.
   */
  async sync(fromOverride?: Date): Promise<SyncResult> {
    if (this.syncing) {
      throw new Error('A sync is already in progress');
    }
    this.syncing = true;
    const start = Date.now();

    try {
      const from = fromOverride ?? this.getLatestDate();
      const to = new Date();

      this.logger.log(
        `Syncing from ${from.toISOString()} → ${to.toISOString()}` +
          (fromOverride ? ' (explicit from date)' : ''),
      );

      const records = await this.apiService.fetchSince(from, to);
      const upserted = this.upsertRecords(records);

      this.logger.log(
        `Sync complete at ${new Date().toISOString()} — fetched ${records.length}, ` +
          `upserted ${upserted} records into csb_requests`,
      );

      return {
        fetched: records.length,
        upserted,
        from: from.toISOString(),
        to: to.toISOString(),
        durationMs: Date.now() - start,
      };
    } finally {
      this.syncing = false;
    }
  }

  /** Returns the date of the most recent record in the DB, defaulting to 30 days ago. */
  private getLatestDate(): Date {
    const row = this.db
      .prepare(
        `SELECT MAX(date_time_init) as latest FROM csb_requests
         WHERE date_time_init IS NOT NULL AND date_time_init != ''`,
      )
      .get() as { latest: string | null };

    if (row?.latest) {
      // Go back 1 day to catch any late-arriving records
      const d = new Date(row.latest);
      d.setDate(d.getDate() - 1);
      return d;
    }

    // No data yet — fetch the last 30 days
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d;
  }

  private upsertRecords(records: Open311Request[]): number {
    if (records.length === 0) return 0;

    // ON CONFLICT ... DO UPDATE (not INSERT OR REPLACE): REPLACE deletes the
    // existing row first, which wiped CSV-only columns the API never supplies
    // (caller_type, city, ...). COALESCE keeps an existing value when the API
    // sends null for a field.
    //
    // Most apiColumns want "fresh wins": COALESCE(excluded.col, csb_requests.col)
    // — a newly-fetched non-null value (e.g. a status change) should overwrite
    // whatever was stored before, and only a null from the API falls back to
    // the existing value.
    //
    // ward and group_name are the opposite (DATA-1, confirmed bug fix after a
    // relayed test-failure report traced the uniform-direction SQL back to
    // the PRD's explicit backfill rule, docs/3.1/prd-data-1.md §5.6: "fill
    // empty fields only... never overwrite an existing value"). Both are
    // computed fresh on every sync (see enrichRecord), so a uniform
    // fresh-wins direction would silently clobber a pre-existing (e.g.
    // CSV-era) ward/group_name any time the freshly computed value differs
    // — the opposite of "fill, never overwrite". These two columns use
    // COALESCE(csb_requests.col, excluded.col) instead: the existing value
    // wins whenever one is already present, and the freshly computed value
    // is used only to fill a null/empty existing value.
    const freshWinsColumns = [
      'status', 'description', 'plain_english_name', 'problem_code',
      'public_resolution', 'date_time_init', 'date_time_closed',
      'prj_complete_date', 'prob_address', 'prob_zip', 'submit_to',
      'srx', 'sry', 'neighborhood',
    ];
    const existingWinsColumns = ['ward', 'group_name'];
    const apiColumns = [...freshWinsColumns, ...existingWinsColumns];

    const setClauses = [
      ...freshWinsColumns.map((col) => `${col} = COALESCE(excluded.${col}, csb_requests.${col})`),
      ...existingWinsColumns.map((col) => `${col} = COALESCE(csb_requests.${col}, excluded.${col})`),
    ];

    const stmt = this.db.prepare(`
      INSERT INTO csb_requests (request_id, ${apiColumns.join(', ')})
      VALUES (@request_id, ${apiColumns.map((col) => `@${col}`).join(', ')})
      ON CONFLICT(request_id) DO UPDATE SET
        ${setClauses.join(',\n        ')}
    `);

    const upsertBatch = this.db.transaction((rows: ReturnType<typeof this.enrichRecord>[]) => {
      for (const row of rows) stmt.run(row);
    });

    const mapped = records
      .filter((r) => r.SERVICE_REQUEST_ID)
      .map((r) => this.enrichRecord(r));

    upsertBatch(mapped);
    return mapped.length;
  }

  /**
   * Builds (or rebuilds) the problem-code→CSV-code and problem-code→group
   * maps from the DB's CSV-era history. Cached in the service; call again
   * explicitly (e.g. in a test) if the underlying data changes and a rebuild
   * is needed.
   */
  private buildCodeMaps(): void {
    const nameRows = this.db
      .prepare(
        `SELECT DISTINCT problem_code AS problemCode, plain_english_name AS plainEnglishName
         FROM csb_requests
         WHERE problem_code IS NOT NULL AND problem_code != ''
           AND plain_english_name IS NOT NULL AND plain_english_name != ''`,
      )
      .all() as { problemCode: string; plainEnglishName: string }[];
    this.problemCodeMap = buildProblemCodeMap(nameRows);

    const groupRows = this.db
      .prepare(
        `SELECT DISTINCT problem_code AS problemCode, group_name AS groupName
         FROM csb_requests
         WHERE problem_code IS NOT NULL AND problem_code != ''
           AND group_name IS NOT NULL AND group_name != ''`,
      )
      .all() as { problemCode: string; groupName: string }[];
    this.groupMap = buildGroupMap(groupRows);
  }

  private getProblemCodeMap(): Map<string, string> {
    if (!this.problemCodeMap) this.buildCodeMaps();
    return this.problemCodeMap as Map<string, string>;
  }

  private getGroupMap(): Map<string, string | null> {
    if (!this.groupMap) this.buildCodeMaps();
    return this.groupMap as Map<string, string | null>;
  }

  private enrichRecord(r: Open311Request) {
    const base = mapRecord(r);

    // Repair sign-flipped srx (and drop true 0/0 / null coordinates) BEFORE
    // any point-in-polygon lookup — repairMercatorPoint() is the established
    // project convention for this (decision-006, lesson-bad-coordinate-repair-policy.md),
    // applied here identically for both ward and neighborhood lookups so
    // neither one runs against a raw, potentially sign-flipped coordinate.
    const repaired = repairMercatorPoint(base.srx, base.sry);

    const ward = repaired ? (this.wardLookup.lookup(repaired.x, repaired.y) ?? null) : null;
    const neighborhood = repaired
      ? (this.neighborhoodLookup.lookup(repaired.x, repaired.y) ?? null)
      : null;

    // Problem code: remap the numeric Open311 code to its CSV text
    // equivalent (by plain_english_name) when a match exists; otherwise keep
    // the numeric code (resolveProblemCode logs the miss).
    const problemCode = base.problem_code
      ? resolveProblemCode(base.problem_code, base.plain_english_name, this.getProblemCodeMap())
      : base.problem_code;

    // Group: derived from the (possibly-remapped) problem code, which is why
    // ordering matters here — the group map is keyed by the CSV-text-form
    // code (post-mapping), since that's how historical group_name data in
    // the DB is keyed.
    const groupName = problemCode ? (this.getGroupMap().get(problemCode) ?? null) : null;

    return { ...base, ward, neighborhood, problem_code: problemCode, group_name: groupName };
  }
}

/** Maps an Open311 response record (ALL-CAPS fields) to our SQLite column names. */
function mapRecord(r: Open311Request) {
  return {
    request_id: String(r.SERVICE_REQUEST_ID),
    status: r.STATUS ?? null,
    description: r.DESCRIPTION ?? null,
    plain_english_name: r.SERVICE_NAME ?? null,
    problem_code: r.SERVICE_CODE != null ? String(r.SERVICE_CODE) : null,
    public_resolution: r.STATUS_NOTES ?? null,
    date_time_init: r.REQUESTED_DATETIME ?? null,
    date_time_closed: r.UPDATED_DATETIME ?? null,
    prj_complete_date: r.EXPECTED_DATETIME ?? null,
    prob_address: r.ADDRESS ?? null,
    prob_zip: r.ZIPCODE ?? null,
    submit_to: r.AGENCY_RESPONSIBLE ?? null,
    // API returns Web Mercator coords as LAT/LONG (matching SRX/SRY in CSV data).
    // These are stored as-is (unrepaired) in srx/sry, same as the CSV era —
    // repairMercatorPoint() is applied only at the point of use (geo-lookups
    // here, and map-points conversion in csb-requests.service.ts), not at
    // storage time, so the raw API value remains in the DB for inspection.
    srx: r.LAT != null ? Number(r.LAT) : null,
    sry: r.LONG != null ? Number(r.LONG) : null,
  };
}
