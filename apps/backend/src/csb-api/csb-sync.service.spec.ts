import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import Database from 'better-sqlite3';
import { DATABASE_TOKEN } from '../database/database.module';
import { CsbApiService, Open311Request } from './csb-api.service';
import { CsbSyncService } from './csb-sync.service';
import { NeighborhoodLookupService } from '../neighborhoods/neighborhood-lookup.service';
import { WardLookupService } from '../wards/ward-lookup.service';

/** Minimal in-memory DB with the csb_requests schema. */
function makeDb(): Database.Database {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE csb_requests (
      request_id        TEXT PRIMARY KEY,
      status            TEXT,
      description       TEXT,
      plain_english_name TEXT,
      problem_code      TEXT,
      public_resolution TEXT,
      date_time_init    TEXT,
      date_time_closed  TEXT,
      prj_complete_date TEXT,
      prob_address      TEXT,
      prob_zip          TEXT,
      submit_to         TEXT,
      srx               REAL,
      sry               REAL,
      neighborhood      TEXT,
      ward              TEXT,
      group_name        TEXT,
      caller_type       TEXT
    )
  `);
  return db;
}

const makeRecord = (overrides: Partial<Open311Request> = {}): Open311Request => ({
  SERVICE_REQUEST_ID: '123',
  STATUS: 'OPEN',
  SERVICE_NAME: 'Pothole',
  SERVICE_CODE: 'POT',
  DESCRIPTION: 'Big pothole',
  STATUS_NOTES: 'Under review',
  AGENCY_RESPONSIBLE: 'Streets',
  REQUESTED_DATETIME: '2025-03-01T10:00:00.000Z',
  UPDATED_DATETIME: '2025-03-02T10:00:00.000Z',
  EXPECTED_DATETIME: '2025-03-15T10:00:00.000Z',
  ADDRESS: '123 Main St',
  ZIPCODE: '63101',
  LAT: 916000,
  LONG: 4280000,
  ...overrides,
});

async function buildModule(
  db: Database.Database,
  mockFetchSince: jest.Mock,
  overrides: {
    neighborhoodLookup?: jest.Mock;
    wardLookup?: jest.Mock;
  } = {},
) {
  const module = await Test.createTestingModule({
    providers: [
      CsbSyncService,
      { provide: DATABASE_TOKEN, useValue: db },
      { provide: CsbApiService, useValue: { fetchSince: mockFetchSince } },
      {
        provide: NeighborhoodLookupService,
        useValue: { lookup: overrides.neighborhoodLookup ?? jest.fn().mockReturnValue(null) },
      },
      {
        provide: WardLookupService,
        useValue: { lookup: overrides.wardLookup ?? jest.fn().mockReturnValue(null) },
      },
    ],
  }).compile();
  const svc = module.get(CsbSyncService);
  svc.onModuleInit();
  return svc;
}

describe('CsbSyncService', () => {
  let service: CsbSyncService;
  let db: Database.Database;
  let mockFetchSince: jest.Mock;

  beforeEach(async () => {
    db = makeDb();
    mockFetchSince = jest.fn().mockResolvedValue([]);
    service = await buildModule(db, mockFetchSince);
  });

  afterEach(() => db.close());

  describe('sync', () => {
    it('returns a SyncResult with correct shape', async () => {
      const result = await service.sync();
      expect(result).toMatchObject({
        fetched: 0,
        upserted: 0,
        from: expect.any(String),
        to: expect.any(String),
        durationMs: expect.any(Number),
      });
    });

    it('upserts fetched records into the database', async () => {
      mockFetchSince.mockResolvedValue([makeRecord()]);

      const result = await service.sync();

      expect(result.fetched).toBe(1);
      expect(result.upserted).toBe(1);

      const row = db.prepare('SELECT * FROM csb_requests WHERE request_id = ?').get('123') as Record<string, unknown>;
      expect(row).toBeTruthy();
      expect(row['status']).toBe('OPEN');
      expect(row['plain_english_name']).toBe('Pothole');
    });

    it('maps all Open311 fields to DB columns correctly', async () => {
      mockFetchSince.mockResolvedValue([makeRecord()]);
      await service.sync();

      const row = db.prepare('SELECT * FROM csb_requests WHERE request_id = ?').get('123') as Record<string, unknown>;
      expect(row['request_id']).toBe('123');
      expect(row['status']).toBe('OPEN');
      expect(row['description']).toBe('Big pothole');
      expect(row['plain_english_name']).toBe('Pothole');
      expect(row['public_resolution']).toBe('Under review');
      expect(row['date_time_init']).toBe('2025-03-01T10:00:00.000Z');
      expect(row['date_time_closed']).toBe('2025-03-02T10:00:00.000Z');
      expect(row['prj_complete_date']).toBe('2025-03-15T10:00:00.000Z');
      expect(row['prob_address']).toBe('123 Main St');
      expect(row['prob_zip']).toBe('63101');
      expect(row['submit_to']).toBe('Streets');
      expect(row['srx']).toBe(916000);
      expect(row['sry']).toBe(4280000);
    });

    it('maps LAT to srx and LONG to sry (Web Mercator mislabeling)', async () => {
      mockFetchSince.mockResolvedValue([makeRecord({ LAT: 111111, LONG: 222222 })]);
      await service.sync();

      const row = db.prepare('SELECT srx, sry FROM csb_requests WHERE request_id = ?').get('123') as Record<string, unknown>;
      expect(row['srx']).toBe(111111);
      expect(row['sry']).toBe(222222);
    });

    it('sets neighborhood from lookup when srx/sry are present', async () => {
      const lookupSpy = jest.fn().mockReturnValue('27');
      const svc = await buildModule(db, mockFetchSince, { neighborhoodLookup: lookupSpy });

      mockFetchSince.mockResolvedValue([makeRecord({ SERVICE_REQUEST_ID: 'nbr-1', LAT: 916000, LONG: 4280000 })]);
      await svc.sync();

      const row = db.prepare('SELECT neighborhood FROM csb_requests WHERE request_id = ?').get('nbr-1') as Record<string, unknown>;
      // repairMercatorPoint() treats a positive srx as sign-flipped (St. Louis
      // srx is always negative) and flips it back BEFORE the lookup call —
      // the lookup is called with the repaired (negated) coordinate, not the
      // raw 916000 the API sent. See repairs-a-sign-flipped-srx tests below
      // for the dedicated coverage of this; asserting it here too keeps this
      // pre-existing test's expectation in sync with enrichRecord()'s actual
      // call signature.
      expect(lookupSpy).toHaveBeenCalledWith(-916000, 4280000);
      expect(row['neighborhood']).toBe('27');
    });

    it('stores null neighborhood when srx/sry are absent', async () => {
      mockFetchSince.mockResolvedValue([makeRecord({ SERVICE_REQUEST_ID: 'no-coord', LAT: undefined, LONG: undefined })]);
      await service.sync();

      const row = db.prepare('SELECT neighborhood FROM csb_requests WHERE request_id = ?').get('no-coord') as Record<string, unknown>;
      expect(row['neighborhood']).toBeNull();
    });

    it('stores null for missing optional fields', async () => {
      const minimal: Open311Request = { SERVICE_REQUEST_ID: '999', STATUS: 'OPEN' };
      mockFetchSince.mockResolvedValue([minimal]);
      await service.sync();

      const row = db.prepare('SELECT * FROM csb_requests WHERE request_id = ?').get('999') as Record<string, unknown>;
      expect(row['description']).toBeNull();
      expect(row['srx']).toBeNull();
      expect(row['sry']).toBeNull();
    });

    it('skips records without a SERVICE_REQUEST_ID', async () => {
      mockFetchSince.mockResolvedValue([
        makeRecord({ SERVICE_REQUEST_ID: '' }),
        makeRecord({ SERVICE_REQUEST_ID: '456' }),
      ]);
      const result = await service.sync();
      expect(result.upserted).toBe(1);
    });

    it('upserts (replaces) existing records on re-sync', async () => {
      mockFetchSince.mockResolvedValue([makeRecord({ STATUS: 'OPEN' })]);
      await service.sync();

      mockFetchSince.mockResolvedValue([makeRecord({ STATUS: 'CLOSED' })]);
      await service.sync();

      const row = db.prepare('SELECT status FROM csb_requests WHERE request_id = ?').get('123') as Record<string, unknown>;
      expect(row['status']).toBe('CLOSED');
      expect(db.prepare('SELECT COUNT(*) as n FROM csb_requests').get()).toEqual({ n: 1 });
    });

    it('preserves CSV-only columns (caller_type) when re-syncing an existing record', async () => {
      db.prepare(`INSERT INTO csb_requests (request_id, status, caller_type)
                  VALUES ('123', 'OPEN', 'Phone')`).run();
      mockFetchSince.mockResolvedValue([makeRecord({ STATUS: 'CLOSED' })]);

      await service.sync();

      const row = db.prepare('SELECT status, caller_type FROM csb_requests WHERE request_id = ?')
        .get('123') as Record<string, unknown>;
      expect(row).toEqual({ status: 'CLOSED', caller_type: 'Phone' });
    });

    it('keeps an existing value when the API sends null for that field', async () => {
      db.prepare(`INSERT INTO csb_requests (request_id, status, prob_address, neighborhood)
                  VALUES ('123', 'OPEN', '500 Broadway', '27')`).run();
      // No ADDRESS and no coordinates (so neighborhood lookup yields null)
      mockFetchSince.mockResolvedValue([makeRecord({ ADDRESS: undefined, LAT: undefined, LONG: undefined })]);

      await service.sync();

      const row = db.prepare('SELECT prob_address, neighborhood FROM csb_requests WHERE request_id = ?')
        .get('123') as Record<string, unknown>;
      expect(row).toEqual({ prob_address: '500 Broadway', neighborhood: '27' });
    });

    it('prevents concurrent syncs', async () => {
      let resolveFetch!: () => void;
      mockFetchSince.mockReturnValue(new Promise<Open311Request[]>((res) => {
        resolveFetch = () => res([]);
      }));

      const first = service.sync();
      await expect(service.sync()).rejects.toThrow('A sync is already in progress');

      resolveFetch();
      await first;
    });

    it('defaults to syncing from 30 days ago when DB is empty', async () => {
      await service.sync();

      const [from] = mockFetchSince.mock.calls[0] as [Date, Date];
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      // Allow ±5 seconds for test execution time
      expect(Math.abs(from.getTime() - thirtyDaysAgo.getTime())).toBeLessThan(5000);
    });

    it('syncs from 1 day before the latest record when data exists', async () => {
      db.prepare(`INSERT INTO csb_requests (request_id, status, date_time_init)
                  VALUES ('old', 'CLOSED', '2025-06-15T00:00:00.000Z')`).run();

      await service.sync();

      const [from] = mockFetchSince.mock.calls[0] as [Date, Date];
      const expected = new Date('2025-06-14T00:00:00.000Z'); // 1 day before
      expect(from.toDateString()).toBe(expected.toDateString());
    });

    it('uses an explicit from date instead of the latest record when given', async () => {
      db.prepare(`INSERT INTO csb_requests (request_id, status, date_time_init)
                  VALUES ('recent', 'OPEN', '2026-11-30T00:00:00.000Z')`).run();
      const explicitFrom = new Date('2026-10-19T00:00:00.000Z');

      const result = await service.sync(explicitFrom);

      const [from] = mockFetchSince.mock.calls[0] as [Date, Date];
      expect(from).toEqual(explicitFrom);
      expect(result.from).toBe('2026-10-19T00:00:00.000Z');
    });
  });

  describe('DATA-1: ward, problem-code mapping, and group enrichment', () => {
    it('computes ward from coordinates when present', async () => {
      const wardLookupSpy = jest.fn().mockReturnValue('06');
      const svc = await buildModule(db, mockFetchSince, { wardLookup: wardLookupSpy });

      mockFetchSince.mockResolvedValue([makeRecord({ SERVICE_REQUEST_ID: 'ward-1', LAT: 916000, LONG: 4280000 })]);
      await svc.sync();

      const row = db.prepare('SELECT ward FROM csb_requests WHERE request_id = ?').get('ward-1') as Record<string, unknown>;
      // Same repair-before-lookup note as the neighborhood-lookup test above:
      // enrichRecord() calls wardLookup.lookup() with the repaired (negated)
      // coordinate, not the raw positive value the API sent.
      expect(wardLookupSpy).toHaveBeenCalledWith(-916000, 4280000);
      expect(row['ward']).toBe('06');
    });

    it('stores null ward when coordinates are absent', async () => {
      mockFetchSince.mockResolvedValue([makeRecord({ SERVICE_REQUEST_ID: 'no-coord', LAT: undefined, LONG: undefined })]);
      await service.sync();

      const row = db.prepare('SELECT ward FROM csb_requests WHERE request_id = ?').get('no-coord') as Record<string, unknown>;
      expect(row['ward']).toBeNull();
    });

    it('maps a numeric problem code to the matching CSV code and derives its group', async () => {
      // Seed CSV-era history: code "Weeds-Vacant Bldg" with plain_english_name
      // "Weeds/Vacant Building", historically associated with group "Forestry".
      db.prepare(`INSERT INTO csb_requests (request_id, problem_code, plain_english_name, group_name)
                  VALUES ('csv-1', 'Weeds-Vacant Bldg', 'Weeds/Vacant Building', 'Forestry')`).run();

      const svc = await buildModule(db, mockFetchSince);
      mockFetchSince.mockResolvedValue([
        makeRecord({ SERVICE_REQUEST_ID: 'api-1', SERVICE_CODE: '740', SERVICE_NAME: 'Weeds/Vacant Building' }),
      ]);
      await svc.sync();

      const row = db.prepare('SELECT problem_code, group_name FROM csb_requests WHERE request_id = ?')
        .get('api-1') as Record<string, unknown>;
      expect(row['problem_code']).toBe('Weeds-Vacant Bldg');
      expect(row['group_name']).toBe('Forestry');
    });

    it('keeps the original numeric code and logs when there is no name match', async () => {
      // resolveProblemCode logs via problem-code-mapping.ts's own Logger
      // instance, not CsbSyncService's — spy on the shared Logger prototype
      // method so the warning is observed regardless of which Logger
      // instance (which module/context name) emits it.
      const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      mockFetchSince.mockResolvedValue([
        makeRecord({ SERVICE_REQUEST_ID: 'unmatched-1', SERVICE_CODE: '999', SERVICE_NAME: 'Totally New Problem Type' }),
      ]);
      await service.sync();

      const row = db.prepare('SELECT problem_code, group_name FROM csb_requests WHERE request_id = ?')
        .get('unmatched-1') as Record<string, unknown>;
      expect(row['problem_code']).toBe('999');
      expect(row['group_name']).toBeNull();
      expect(warnSpy).toHaveBeenCalled();
      const loggedUnmatchedCode = warnSpy.mock.calls.some(
        (call) => typeof call[0] === 'string' && call[0].includes('999') && call[0].includes('Totally New Problem Type'),
      );
      expect(loggedUnmatchedCode).toBe(true);
      warnSpy.mockRestore();
    });

    it('does not overwrite a pre-existing CSV-era ward/group_name when re-syncing', async () => {
      db.prepare(`INSERT INTO csb_requests (request_id, status, ward, group_name)
                  VALUES ('123', 'OPEN', '06', 'Streets')`).run();
      const wardLookupSpy = jest.fn().mockReturnValue('12'); // would compute a different ward
      const svc = await buildModule(db, mockFetchSince, { wardLookup: wardLookupSpy });

      mockFetchSince.mockResolvedValue([makeRecord({ STATUS: 'CLOSED', LAT: 916000, LONG: 4280000 })]);
      await svc.sync();

      const row = db.prepare('SELECT status, ward, group_name FROM csb_requests WHERE request_id = ?')
        .get('123') as Record<string, unknown>;
      expect(row).toEqual({ status: 'CLOSED', ward: '06', group_name: 'Streets' });
    });

    it('fills a null ward/group_name on re-sync when no prior value existed', async () => {
      // The "existing wins" direction must only protect a column that
      // already has a value — it must still let a freshly computed
      // ward/group_name fill in a previously-null value (the "fill empty
      // fields" half of the PRD's backfill rule), not just leave every
      // post-fix sync permanently stuck at null.
      db.prepare(`INSERT INTO csb_requests (request_id, status)
                  VALUES ('123', 'OPEN')`).run();
      const wardLookupSpy = jest.fn().mockReturnValue('12');
      const svc = await buildModule(db, mockFetchSince, { wardLookup: wardLookupSpy });

      mockFetchSince.mockResolvedValue([
        makeRecord({ SERVICE_CODE: '740', SERVICE_NAME: 'Weeds/Vacant Building', LAT: 916000, LONG: 4280000 }),
      ]);
      // Seed a CSV-history row so group_name resolves to a non-null value.
      db.prepare(`INSERT INTO csb_requests (request_id, problem_code, plain_english_name, group_name)
                  VALUES ('csv-2', 'Weeds-Vacant Bldg', 'Weeds/Vacant Building', 'Forestry')`).run();
      await svc.onModuleInit(); // rebuild code maps now that csv-2 exists

      await svc.sync();

      const row = db.prepare('SELECT ward, group_name FROM csb_requests WHERE request_id = ?')
        .get('123') as Record<string, unknown>;
      expect(row).toEqual({ ward: '12', group_name: 'Forestry' });
    });

    it('repairs a sign-flipped srx before calling wardLookup.lookup (not the raw positive value)', async () => {
      // Open311 sometimes sends a positive srx (sign-flipped — St. Louis is
      // always west of the prime meridian, so a real srx is negative).
      // repairMercatorPoint() must flip it back to negative before it
      // reaches wardLookup.lookup(), per decision-006 /
      // lesson-bad-coordinate-repair-policy.md.
      const wardLookupSpy = jest.fn().mockReturnValue('07');
      const svc = await buildModule(db, mockFetchSince, { wardLookup: wardLookupSpy });

      mockFetchSince.mockResolvedValue([
        makeRecord({ SERVICE_REQUEST_ID: 'flipped-1', LAT: 10046885, LONG: 4666741 }),
      ]);
      await svc.sync();

      // Called with the repaired (negated) srx, not the raw positive value.
      expect(wardLookupSpy).toHaveBeenCalledWith(-10046885, 4666741);

      const row = db.prepare('SELECT ward, srx FROM csb_requests WHERE request_id = ?')
        .get('flipped-1') as Record<string, unknown>;
      expect(row['ward']).toBe('07');
      // The raw (unrepaired) value is still what's stored in srx — the
      // repair is applied only at the point of the geo-lookup, not at
      // storage time (mirrors getMapPoints()'s repair-at-point-of-use
      // pattern in csb-requests.service.ts).
      expect(row['srx']).toBe(10046885);
    });

    it('repairs a sign-flipped srx before calling neighborhoodLookup.lookup (not the raw positive value)', async () => {
      const neighborhoodLookupSpy = jest.fn().mockReturnValue('14');
      const svc = await buildModule(db, mockFetchSince, { neighborhoodLookup: neighborhoodLookupSpy });

      mockFetchSince.mockResolvedValue([
        makeRecord({ SERVICE_REQUEST_ID: 'flipped-2', LAT: 10046885, LONG: 4666741 }),
      ]);
      await svc.sync();

      expect(neighborhoodLookupSpy).toHaveBeenCalledWith(-10046885, 4666741);

      const row = db.prepare('SELECT neighborhood FROM csb_requests WHERE request_id = ?')
        .get('flipped-2') as Record<string, unknown>;
      expect(row['neighborhood']).toBe('14');
    });

    it('does not call ward/neighborhood lookup for a true 0/0 coordinate (unrepairable)', async () => {
      const wardLookupSpy = jest.fn().mockReturnValue('01');
      const neighborhoodLookupSpy = jest.fn().mockReturnValue('01');
      const svc = await buildModule(db, mockFetchSince, {
        wardLookup: wardLookupSpy,
        neighborhoodLookup: neighborhoodLookupSpy,
      });

      mockFetchSince.mockResolvedValue([
        makeRecord({ SERVICE_REQUEST_ID: 'zero-zero', LAT: 0, LONG: 0 }),
      ]);
      await svc.sync();

      expect(wardLookupSpy).not.toHaveBeenCalled();
      expect(neighborhoodLookupSpy).not.toHaveBeenCalled();

      const row = db.prepare('SELECT ward, neighborhood FROM csb_requests WHERE request_id = ?')
        .get('zero-zero') as Record<string, unknown>;
      expect(row['ward']).toBeNull();
      expect(row['neighborhood']).toBeNull();
    });
  });
});
