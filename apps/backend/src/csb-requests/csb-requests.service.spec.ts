import Database from 'better-sqlite3';
import { Test } from '@nestjs/testing';
import { DATABASE_TOKEN } from '../database/database.module';
import { CsbRequestsService, repairMercatorPoint, normalizeWard } from './csb-requests.service';
import { NeighborhoodLookupService } from '../neighborhoods/neighborhood-lookup.service';

function makeDb(): Database.Database {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE csb_requests (
      request_id         TEXT PRIMARY KEY,
      caller_type        TEXT,
      city               TEXT,
      date_cancelled     TEXT,
      date_invt_done     TEXT,
      date_time_closed   TEXT,
      date_time_init     TEXT,
      description        TEXT,
      explanation        TEXT,
      grandparent_id     TEXT,
      grandparent_node   TEXT,
      group_name         TEXT,
      neighborhood       TEXT,
      parent_id          TEXT,
      parent_node        TEXT,
      plain_english_name TEXT,
      prj_complete_date  TEXT,
      prob_address       TEXT,
      prob_add_type      TEXT,
      problem_code       TEXT,
      problems_id        TEXT,
      prob_zip           TEXT,
      public_resolution  TEXT,
      srx                REAL,
      sry                REAL,
      status             TEXT,
      submit_to          TEXT,
      ward               TEXT
    )
  `);
  return db;
}

function insertRow(db: Database.Database, overrides: Record<string, unknown> = {}) {
  const defaults = {
    request_id: `req-${Math.random()}`,
    status: 'OPEN',
    description: 'Test request',
    plain_english_name: 'Pothole',
    problem_code: 'POT',
    neighborhood: '27',
    ward: '6',
    group_name: 'Streets',
    date_time_init: '2025-03-01T10:00:00.000Z',
    prob_address: '100 Main St',
    public_resolution: null,
    srx: null,
    sry: null,
  };
  const row = { ...defaults, ...overrides };
  db.prepare(
    `INSERT INTO csb_requests (${Object.keys(row).join(', ')})
     VALUES (${Object.keys(row).map(() => '?').join(', ')})`,
  ).run(Object.values(row));
  return row;
}

describe('CsbRequestsService', () => {
  let service: CsbRequestsService;
  let db: Database.Database;

  beforeEach(async () => {
    db = makeDb();

    const module = await Test.createTestingModule({
      providers: [
        CsbRequestsService,
        { provide: DATABASE_TOKEN, useValue: db },
        { provide: NeighborhoodLookupService, useValue: { lookup: jest.fn().mockReturnValue(null) } },
      ],
    }).compile();

    service = module.get(CsbRequestsService);
  });

  afterEach(() => db.close());

  describe('search', () => {
    it('returns all records when no filters applied', () => {
      insertRow(db, { request_id: 'r1' });
      insertRow(db, { request_id: 'r2' });

      const result = service.search({ page: 1, pageSize: 25 });
      expect(result.total).toBe(2);
      expect(result.data).toHaveLength(2);
    });

    it('filters by keyword in description', () => {
      insertRow(db, { request_id: 'r1', description: 'Large pothole on Broadway', plain_english_name: 'Street Issue' });
      insertRow(db, { request_id: 'r2', description: 'Broken streetlight', plain_english_name: 'Light Repair' });

      const result = service.search({ keyword: 'pothole', page: 1, pageSize: 25 });
      expect(result.total).toBe(1);
      expect(result.data[0].requestId).toBe('r1');
    });

    it('filters by keyword in prob_address', () => {
      insertRow(db, { request_id: 'r1', prob_address: '500 Broadway' });
      insertRow(db, { request_id: 'r2', prob_address: '200 Oak St' });

      const result = service.search({ keyword: 'Broadway', page: 1, pageSize: 25 });
      expect(result.total).toBe(1);
    });

    it('filters by keyword in request_id', () => {
      insertRow(db, { request_id: 'ABC-001' });
      insertRow(db, { request_id: 'XYZ-999' });

      const result = service.search({ keyword: 'ABC', page: 1, pageSize: 25 });
      expect(result.total).toBe(1);
      expect(result.data[0].requestId).toBe('ABC-001');
    });

    it('filters by neighborhood', () => {
      insertRow(db, { request_id: 'r1', neighborhood: '27' });
      insertRow(db, { request_id: 'r2', neighborhood: '15' });

      const result = service.search({ neighborhood: '27', page: 1, pageSize: 25 });
      expect(result.total).toBe(1);
      expect(result.data[0].neighborhood).toBe('27');
    });

    it('filters by ward', () => {
      insertRow(db, { request_id: 'r1', ward: '6' });
      insertRow(db, { request_id: 'r2', ward: '12' });

      const result = service.search({ ward: '6', page: 1, pageSize: 25 });
      expect(result.total).toBe(1);
    });

    it('filters by status', () => {
      insertRow(db, { request_id: 'r1', status: 'OPEN' });
      insertRow(db, { request_id: 'r2', status: 'CLOSED' });

      const result = service.search({ status: 'CLOSED', page: 1, pageSize: 25 });
      expect(result.total).toBe(1);
      expect(result.data[0].status).toBe('CLOSED');
    });

    it('filters by group', () => {
      insertRow(db, { request_id: 'r1', group_name: 'Streets' });
      insertRow(db, { request_id: 'r2', group_name: 'Parks' });

      const result = service.search({ group: 'Parks', page: 1, pageSize: 25 });
      expect(result.total).toBe(1);
    });

    it('filters by problemCode', () => {
      insertRow(db, { request_id: 'r1', problem_code: 'POT' });
      insertRow(db, { request_id: 'r2', problem_code: 'GRFF' });

      const result = service.search({ problemCode: 'GRFF', page: 1, pageSize: 25 });
      expect(result.total).toBe(1);
    });

    it('filters by year', () => {
      insertRow(db, { request_id: 'r1', date_time_init: '2025-06-01T00:00:00.000Z' });
      insertRow(db, { request_id: 'r2', date_time_init: '2024-06-01T00:00:00.000Z' });

      const result = service.search({ year: 2025, page: 1, pageSize: 25 });
      expect(result.total).toBe(1);
      expect(result.data[0].requestId).toBe('r1');
    });

    it('filters by month', () => {
      insertRow(db, { request_id: 'r1', date_time_init: '2025-03-15T00:00:00.000Z' });
      insertRow(db, { request_id: 'r2', date_time_init: '2025-07-01T00:00:00.000Z' });

      const result = service.search({ month: 3, page: 1, pageSize: 25 });
      expect(result.total).toBe(1);
      expect(result.data[0].requestId).toBe('r1');
    });

    it('filters by dateFrom', () => {
      insertRow(db, { request_id: 'r1', date_time_init: '2025-06-01T00:00:00.000Z' });
      insertRow(db, { request_id: 'r2', date_time_init: '2025-01-01T00:00:00.000Z' });

      const result = service.search({ dateFrom: '2025-05-01', page: 1, pageSize: 25 });
      expect(result.total).toBe(1);
    });

    it('filters by dateTo', () => {
      insertRow(db, { request_id: 'r1', date_time_init: '2025-01-01T00:00:00.000Z' });
      insertRow(db, { request_id: 'r2', date_time_init: '2025-12-01T00:00:00.000Z' });

      const result = service.search({ dateTo: '2025-06-01', page: 1, pageSize: 25 });
      expect(result.total).toBe(1);
    });

    it('combines multiple filters', () => {
      insertRow(db, { request_id: 'r1', status: 'OPEN', ward: '6', description: 'pothole', plain_english_name: 'Road' });
      insertRow(db, { request_id: 'r2', status: 'OPEN', ward: '6', description: 'graffiti', plain_english_name: 'Graffiti' });
      insertRow(db, { request_id: 'r3', status: 'CLOSED', ward: '6', description: 'pothole', plain_english_name: 'Road' });

      const result = service.search({ keyword: 'pothole', status: 'OPEN', ward: '6', page: 1, pageSize: 25 });
      expect(result.total).toBe(1);
      expect(result.data[0].requestId).toBe('r1');
    });

    it('paginates results correctly', () => {
      for (let i = 1; i <= 5; i++) {
        insertRow(db, { request_id: `r${i}`, date_time_init: `2025-0${i}-01T00:00:00.000Z` });
      }

      const page1 = service.search({ page: 1, pageSize: 2 });
      const page2 = service.search({ page: 2, pageSize: 2 });
      const page3 = service.search({ page: 3, pageSize: 2 });

      expect(page1.total).toBe(5);
      expect(page1.data).toHaveLength(2);
      expect(page2.data).toHaveLength(2);
      expect(page3.data).toHaveLength(1);
    });

    it('returns empty result when no records match', () => {
      insertRow(db, { request_id: 'r1', status: 'OPEN' });

      const result = service.search({ status: 'CLOSED', page: 1, pageSize: 25 });
      expect(result.total).toBe(0);
      expect(result.data).toHaveLength(0);
    });

    it('maps DB columns to camelCase CsbRequest fields', () => {
      insertRow(db, {
        request_id: 'map-test',
        plain_english_name: 'Graffiti Removal',
        prob_address: '500 Olive St',
        neighborhood: '35',
        ward: '7',
        status: 'CLOSED',
        date_time_init: '2025-04-01T00:00:00.000Z',
      });

      const result = service.search({ page: 1, pageSize: 25 });
      const row = result.data[0];

      expect(row.requestId).toBe('map-test');
      expect(row.plainEnglishNameForProblemCode).toBe('Graffiti Removal');
      expect(row.probAddress).toBe('500 Olive St');
      expect(row.neighborhood).toBe('35');
      expect(row.ward).toBe('7');
      expect(row.status).toBe('CLOSED');
      expect(row.dateTimeInit).toBe('2025-04-01T00:00:00.000Z');
    });
  });

  describe('getMonthlyStats', () => {
    it('returns monthly counts grouped by year and month', () => {
      insertRow(db, { request_id: 'r1', date_time_init: '2025-01-10T00:00:00.000Z' });
      insertRow(db, { request_id: 'r2', date_time_init: '2025-01-20T00:00:00.000Z' });
      insertRow(db, { request_id: 'r3', date_time_init: '2025-03-05T00:00:00.000Z' });

      const stats = service.getMonthlyStats();

      expect(stats).toHaveLength(2);
      expect(stats[0]).toMatchObject({ year: 2025, month: 1, count: 2 });
      expect(stats[1]).toMatchObject({ year: 2025, month: 3, count: 1 });
    });

    it('includes a human-readable label', () => {
      insertRow(db, { request_id: 'r1', date_time_init: '2025-06-01T00:00:00.000Z' });

      const stats = service.getMonthlyStats();
      expect(stats[0].label).toMatch(/Jun.+2025/);
    });

    it('excludes records with null or empty date_time_init', () => {
      insertRow(db, { request_id: 'r1', date_time_init: null });
      insertRow(db, { request_id: 'r2', date_time_init: '' });
      insertRow(db, { request_id: 'r3', date_time_init: '2025-06-01T00:00:00.000Z' });

      const stats = service.getMonthlyStats();
      expect(stats).toHaveLength(1);
    });

    it('returns empty array when table is empty', () => {
      expect(service.getMonthlyStats()).toEqual([]);
    });

    it('excludes the current month', () => {
      const now = new Date();
      const currentMonthDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-15T00:00:00.000Z`;
      const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 15).toISOString();
      insertRow(db, { request_id: 'current', date_time_init: currentMonthDate });
      insertRow(db, { request_id: 'past', date_time_init: lastMonthDate });

      const stats = service.getMonthlyStats();
      const requestIds = stats.flatMap((s) => s.count);
      // current month should not appear; past month should
      expect(stats.some((s) => s.year === now.getFullYear() && s.month === now.getMonth() + 1)).toBe(false);
      expect(stats.length).toBeGreaterThanOrEqual(1);
    });

    it('filters by neighborhood using exact match', () => {
      insertRow(db, { request_id: 'r1', neighborhood: '27', date_time_init: '2025-01-10T00:00:00.000Z' });
      insertRow(db, { request_id: 'r2', neighborhood: '15', date_time_init: '2025-01-20T00:00:00.000Z' });
      insertRow(db, { request_id: 'r3', neighborhood: '27', date_time_init: '2025-02-05T00:00:00.000Z' });

      const stats = service.getMonthlyStats('27');
      const totalCount = stats.reduce((sum, s) => sum + s.count, 0);
      expect(totalCount).toBe(2);
    });

    it('returns all neighborhoods when no neighborhood filter given', () => {
      insertRow(db, { request_id: 'r1', neighborhood: '27', date_time_init: '2025-01-10T00:00:00.000Z' });
      insertRow(db, { request_id: 'r2', neighborhood: '15', date_time_init: '2025-01-20T00:00:00.000Z' });

      const stats = service.getMonthlyStats();
      const totalCount = stats.reduce((sum, s) => sum + s.count, 0);
      expect(totalCount).toBe(2);
    });
  });

  describe('getFilterOptions', () => {
    it('returns distinct values for all filterable fields', () => {
      insertRow(db, { request_id: 'r1', neighborhood: '27', ward: '6', status: 'OPEN', group_name: 'Streets', problem_code: 'POT', date_time_init: '2025-03-01T00:00:00.000Z' });
      insertRow(db, { request_id: 'r2', neighborhood: '15', ward: '12', status: 'CLOSED', group_name: 'Parks', problem_code: 'GRFF', date_time_init: '2025-06-01T00:00:00.000Z' });

      const options = service.getFilterOptions();

      expect(options.neighborhoods).toEqual(expect.arrayContaining(['15', '27']));
      expect(options.wards).toEqual(expect.arrayContaining(['12', '6']));
      expect(options.statuses).toEqual(expect.arrayContaining(['CLOSED', 'OPEN']));
      expect(options.groups).toEqual(expect.arrayContaining(['Parks', 'Streets']));
      expect(options.problemCodes).toEqual(expect.arrayContaining(['GRFF', 'POT']));
      expect(options.years).toEqual(expect.arrayContaining([2025]));
    });

    it('excludes null and empty values', () => {
      insertRow(db, { request_id: 'r1', neighborhood: null, ward: '', status: 'OPEN', group_name: 'Streets', problem_code: 'POT', date_time_init: '2025-01-01T00:00:00.000Z' });

      const options = service.getFilterOptions();

      expect(options.neighborhoods).toEqual([]);
      expect(options.wards).toEqual([]);
    });

    it('returns years in descending order', () => {
      insertRow(db, { request_id: 'r1', date_time_init: '2024-01-01T00:00:00.000Z' });
      insertRow(db, { request_id: 'r2', date_time_init: '2026-01-01T00:00:00.000Z' });
      insertRow(db, { request_id: 'r3', date_time_init: '2025-01-01T00:00:00.000Z' });

      const options = service.getFilterOptions();

      expect(options.years).toEqual([2026, 2025, 2024]);
    });

    it('surfaces a backfilled/enriched API-synced row in distinct lists (DATA-1 cross-cutting check)', () => {
      // Simulates a row that went through CsbSyncService.enrichRecord() and
      // CsbRequestsService backfill: ward/group/problem-code all populated
      // with no shape changes needed here or in search()/getMapPoints().
      insertRow(db, {
        request_id: 'api-synced-1',
        neighborhood: null,
        ward: '09',
        status: 'OPEN',
        group_name: 'Streets',
        problem_code: 'Weeds-Vacant Bldg',
        date_time_init: '2026-04-01T00:00:00.000Z',
        srx: -10046885,
        sry: 4666741,
      });

      const options = service.getFilterOptions();
      expect(options.wards).toContain('09');
      expect(options.groups).toContain('Streets');
      expect(options.problemCodes).toContain('Weeds-Vacant Bldg');

      const searchResult = service.search({ ward: '09', page: 1, pageSize: 25 });
      expect(searchResult.total).toBe(1);
      expect(searchResult.data[0].requestId).toBe('api-synced-1');

      const mapPoints = service.getMapPoints(
        { ward: '09' },
        new Date('2026-04-15T00:00:00.000Z'),
      );
      expect(mapPoints).toHaveLength(1);
      expect(mapPoints[0].requestId).toBe('api-synced-1');
    });
  });

  describe('getGroupStats', () => {
    it('returns counts grouped by group_name, sorted descending', () => {
      insertRow(db, { request_id: 'r1', group_name: 'Streets' });
      insertRow(db, { request_id: 'r2', group_name: 'Animals' });
      insertRow(db, { request_id: 'r3', group_name: 'Streets' });
      insertRow(db, { request_id: 'r4', group_name: 'Streets' });

      const result = service.getGroupStats();
      expect(result[0]).toMatchObject({ group: 'Streets', count: 3 });
      expect(result[1]).toMatchObject({ group: 'Animals', count: 1 });
    });

    it('filters by neighborhood', () => {
      insertRow(db, { request_id: 'r1', group_name: 'Streets', neighborhood: '27' });
      insertRow(db, { request_id: 'r2', group_name: 'Streets', neighborhood: '15' });
      insertRow(db, { request_id: 'r3', group_name: 'Animals', neighborhood: '27' });

      const result = service.getGroupStats('27');
      const total = result.reduce((s, r) => s + r.count, 0);
      expect(total).toBe(2);
      expect(result.find((r) => r.group === 'Streets')?.count).toBe(1);
    });

    it('filters by year', () => {
      insertRow(db, { request_id: 'r1', group_name: 'Streets', date_time_init: '2025-03-01T00:00:00.000Z' });
      insertRow(db, { request_id: 'r2', group_name: 'Streets', date_time_init: '2026-03-01T00:00:00.000Z' });

      const result = service.getGroupStats(undefined, 2025);
      expect(result.reduce((s, r) => s + r.count, 0)).toBe(1);
    });

    it('filters by year and month', () => {
      insertRow(db, { request_id: 'r1', group_name: 'Streets', date_time_init: '2025-01-01T00:00:00.000Z' });
      insertRow(db, { request_id: 'r2', group_name: 'Streets', date_time_init: '2025-03-01T00:00:00.000Z' });
      insertRow(db, { request_id: 'r3', group_name: 'Animals', date_time_init: '2025-01-15T00:00:00.000Z' });

      const result = service.getGroupStats(undefined, 2025, 1);
      const total = result.reduce((s, r) => s + r.count, 0);
      expect(total).toBe(2);
    });

    it('excludes rows with null or empty group_name', () => {
      insertRow(db, { request_id: 'r1', group_name: null });
      insertRow(db, { request_id: 'r2', group_name: '' });
      insertRow(db, { request_id: 'r3', group_name: 'Parks' });

      const result = service.getGroupStats();
      expect(result).toHaveLength(1);
      expect(result[0].group).toBe('Parks');
    });

    it('returns empty array when no records match', () => {
      expect(service.getGroupStats('99')).toEqual([]);
    });
  });

  describe('backfillNeighborhoods', () => {
    it('updates records that have srx/sry but no neighborhood', async () => {
      const mockLookup = jest.fn().mockReturnValue('27');
      const module = await Test.createTestingModule({
        providers: [
          CsbRequestsService,
          { provide: DATABASE_TOKEN, useValue: db },
          { provide: NeighborhoodLookupService, useValue: { lookup: mockLookup } },
        ],
      }).compile();
      const svc = module.get(CsbRequestsService);

      insertRow(db, { request_id: 'r1', neighborhood: null, srx: -10046885, sry: 4666741 });
      insertRow(db, { request_id: 'r2', neighborhood: '15' }); // already has neighborhood

      svc.backfillNeighborhoods();

      const r1 = db.prepare('SELECT neighborhood FROM csb_requests WHERE request_id = ?').get('r1') as Record<string, unknown>;
      const r2 = db.prepare('SELECT neighborhood FROM csb_requests WHERE request_id = ?').get('r2') as Record<string, unknown>;
      expect(r1['neighborhood']).toBe('27');
      expect(r2['neighborhood']).toBe('15'); // unchanged
      expect(mockLookup).toHaveBeenCalledTimes(1);
      expect(mockLookup).toHaveBeenCalledWith(-10046885, 4666741);
    });

    it('skips records where lookup returns null', () => {
      insertRow(db, { request_id: 'r1', neighborhood: null, srx: 0, sry: 0 });

      service.backfillNeighborhoods(); // mock returns null by default

      const row = db.prepare('SELECT neighborhood FROM csb_requests WHERE request_id = ?').get('r1') as Record<string, unknown>;
      expect(row['neighborhood']).toBeNull();
    });

    it('skips records without coordinates', () => {
      insertRow(db, { request_id: 'r1', neighborhood: null, srx: null, sry: null });

      service.backfillNeighborhoods();

      const row = db.prepare('SELECT neighborhood FROM csb_requests WHERE request_id = ?').get('r1') as Record<string, unknown>;
      expect(row['neighborhood']).toBeNull();
    });

    it('returns the count of updated records', async () => {
      const module = await Test.createTestingModule({
        providers: [
          CsbRequestsService,
          { provide: DATABASE_TOKEN, useValue: db },
          { provide: NeighborhoodLookupService, useValue: { lookup: jest.fn().mockReturnValue('42') } },
        ],
      }).compile();
      const svc = module.get(CsbRequestsService);

      insertRow(db, { request_id: 'r1', neighborhood: null, srx: -10046885, sry: 4666741 });
      insertRow(db, { request_id: 'r2', neighborhood: null, srx: -10040000, sry: 4670000 });

      expect(svc.backfillNeighborhoods()).toBe(2);
    });
  });

  describe('repairMercatorPoint', () => {
    it('passes through valid (negative srx) coordinates unchanged', () => {
      expect(repairMercatorPoint(-10046885, 4666741)).toEqual({ x: -10046885, y: 4666741 });
    });

    it('flips the sign of a positive (sign-flipped) srx', () => {
      expect(repairMercatorPoint(10046885, 4666741)).toEqual({ x: -10046885, y: 4666741 });
    });

    it('treats true 0/0 as unrecoverable junk and returns null', () => {
      expect(repairMercatorPoint(0, 0)).toBeNull();
    });

    it('returns null when either coordinate is null', () => {
      expect(repairMercatorPoint(null, null)).toBeNull();
      expect(repairMercatorPoint(null, 4666741)).toBeNull();
      expect(repairMercatorPoint(-10046885, null)).toBeNull();
    });
  });

  describe('normalizeWard', () => {
    it.each([
      ['01', '01'],
      ['1', '01'],
      ['14', '14'],
      ['15', null],
      ['10th', null],
      ['50', null],
      ['100', null],
      ['.', null],
      ['', null],
    ])('normalizes %p to %p', (input, expected) => {
      expect(normalizeWard(input)).toBe(expected);
    });

    it('returns null for null input', () => {
      expect(normalizeWard(null)).toBeNull();
    });

    it('returns null for undefined input', () => {
      expect(normalizeWard(undefined)).toBeNull();
    });
  });

  describe('migrateWards (onModuleInit)', () => {
    it('normalizes junk ward values on module init', async () => {
      insertRow(db, { request_id: 'r1', ward: '1' });
      insertRow(db, { request_id: 'r2', ward: '10th' });
      insertRow(db, { request_id: 'r3', ward: '100' });

      const module = await Test.createTestingModule({
        providers: [
          CsbRequestsService,
          { provide: DATABASE_TOKEN, useValue: db },
          { provide: NeighborhoodLookupService, useValue: { lookup: jest.fn().mockReturnValue(null) } },
        ],
      }).compile();
      module.get(CsbRequestsService).onModuleInit();

      const r1 = db.prepare('SELECT ward FROM csb_requests WHERE request_id = ?').get('r1') as Record<string, unknown>;
      const r2 = db.prepare('SELECT ward FROM csb_requests WHERE request_id = ?').get('r2') as Record<string, unknown>;
      const r3 = db.prepare('SELECT ward FROM csb_requests WHERE request_id = ?').get('r3') as Record<string, unknown>;
      expect(r1['ward']).toBe('01');
      expect(r2['ward']).toBeNull();
      expect(r3['ward']).toBeNull();
    });

    it('does not redundantly update already-clean ward values', async () => {
      insertRow(db, { request_id: 'r1', ward: '06' });

      // sqlite's `changes` count after the migration transaction tells us
      // directly whether any UPDATE actually ran, which is a stronger
      // assertion than just checking the final value (which could pass even
      // if a no-op UPDATE SET ward = '06' WHERE ward = '06' had fired).
      const changesBefore = db.prepare('SELECT total_changes() as n').get() as { n: number };

      const module = await Test.createTestingModule({
        providers: [
          CsbRequestsService,
          { provide: DATABASE_TOKEN, useValue: db },
          { provide: NeighborhoodLookupService, useValue: { lookup: jest.fn().mockReturnValue(null) } },
        ],
      }).compile();
      module.get(CsbRequestsService).onModuleInit();

      const changesAfter = db.prepare('SELECT total_changes() as n').get() as { n: number };
      // migrateNeighborhoods() also runs during onModuleInit with no rows to
      // touch (no neighborhood values inserted here), so any growth in
      // total_changes() would come from an unwanted ward UPDATE.
      expect(changesAfter.n).toBe(changesBefore.n);

      const r1 = db.prepare('SELECT ward FROM csb_requests WHERE request_id = ?').get('r1') as Record<string, unknown>;
      expect(r1['ward']).toBe('06');
    });

    it('running migration twice is a no-op the second time', async () => {
      insertRow(db, { request_id: 'r1', ward: '10th' });
      insertRow(db, { request_id: 'r2', ward: '7' });

      const module = await Test.createTestingModule({
        providers: [
          CsbRequestsService,
          { provide: DATABASE_TOKEN, useValue: db },
          { provide: NeighborhoodLookupService, useValue: { lookup: jest.fn().mockReturnValue(null) } },
        ],
      }).compile();
      const svc = module.get(CsbRequestsService);

      svc.onModuleInit();
      const afterFirst = db.prepare('SELECT request_id, ward FROM csb_requests ORDER BY request_id').all();

      const changesBeforeSecond = db.prepare('SELECT total_changes() as n').get() as { n: number };
      svc.onModuleInit();
      const changesAfterSecond = db.prepare('SELECT total_changes() as n').get() as { n: number };
      const afterSecond = db.prepare('SELECT request_id, ward FROM csb_requests ORDER BY request_id').all();

      expect(afterSecond).toEqual(afterFirst);
      expect(changesAfterSecond.n).toBe(changesBeforeSecond.n); // no UPDATE ran on the second pass
      expect(afterFirst).toEqual([
        { request_id: 'r1', ward: null },
        { request_id: 'r2', ward: '07' },
      ]);
    });
  });

  describe('getMapPoints', () => {
    // Default insertRow date is 2025-03-01, so pin "now" to March 2025 for unfiltered calls.
    const march2025 = new Date('2025-03-15T12:00:00.000Z');

    it('converts valid srx/sry to a sane St. Louis-area lat/lng', () => {
      insertRow(db, { request_id: 'r1', srx: -10046885, sry: 4666741 });

      const [point] = service.getMapPoints({}, march2025);
      expect(point.requestId).toBe('r1');
      // St. Louis is roughly lat 38.6, lng -90.2
      expect(point.lat).toBeGreaterThan(38);
      expect(point.lat).toBeLessThan(39);
      expect(point.lng).toBeGreaterThan(-91);
      expect(point.lng).toBeLessThan(-90);
    });

    it('repairs a sign-flipped srx before converting', () => {
      insertRow(db, { request_id: 'r1', srx: 10046885, sry: 4666741 });

      const [point] = service.getMapPoints({}, march2025);
      expect(point.lng).toBeGreaterThan(-91);
      expect(point.lng).toBeLessThan(-90);
    });

    it('excludes rows with true 0/0 coordinates', () => {
      insertRow(db, { request_id: 'r1', srx: 0, sry: 0 });

      expect(service.getMapPoints({}, march2025)).toEqual([]);
    });

    it('excludes rows with null srx/sry', () => {
      insertRow(db, { request_id: 'r1', srx: null, sry: null });

      expect(service.getMapPoints({}, march2025)).toEqual([]);
    });

    it('filters by neighborhood', () => {
      insertRow(db, { request_id: 'r1', neighborhood: '27', srx: -10046885, sry: 4666741 });
      insertRow(db, { request_id: 'r2', neighborhood: '15', srx: -10040000, sry: 4670000 });

      const result = service.getMapPoints({ neighborhood: '27' }, march2025);
      expect(result).toHaveLength(1);
      expect(result[0].requestId).toBe('r1');
    });

    it('includes the other map-relevant fields', () => {
      insertRow(db, {
        request_id: 'r1',
        srx: -10046885,
        sry: 4666741,
        ward: '6',
        plain_english_name: 'Pothole',
        prob_address: '100 Main St',
        status: 'OPEN',
        date_time_init: '2025-03-01T10:00:00.000Z',
      });

      const [point] = service.getMapPoints({}, march2025);
      expect(point.ward).toBe('6');
      expect(point.problemName).toBe('Pothole');
      expect(point.address).toBe('100 Main St');
      expect(point.status).toBe('OPEN');
      expect(point.dateTimeInit).toBe('2025-03-01T10:00:00.000Z');
    });

    describe('month scoping (decision-008)', () => {
      const stLouisCoords = { srx: -10046885, sry: 4666741 };

      it('defaults to the current UTC year and month when neither is given', () => {
        insertRow(db, { request_id: 'current', ...stLouisCoords, date_time_init: '2026-11-10T00:00:00.000Z' });
        insertRow(db, { request_id: 'lastMonth', ...stLouisCoords, date_time_init: '2026-10-10T00:00:00.000Z' });
        insertRow(db, { request_id: 'lastYear', ...stLouisCoords, date_time_init: '2025-11-10T00:00:00.000Z' });

        const result = service.getMapPoints({}, new Date('2026-11-30T12:00:00.000Z'));
        expect(result.map((p) => p.requestId)).toEqual(['current']);
      });

      it('defaults the month to the current UTC month when only year is given', () => {
        insertRow(db, { request_id: 'nov2025', ...stLouisCoords, date_time_init: '2025-11-10T00:00:00.000Z' });
        insertRow(db, { request_id: 'mar2025', ...stLouisCoords, date_time_init: '2025-03-10T00:00:00.000Z' });

        const result = service.getMapPoints({ year: 2025 }, new Date('2026-11-30T12:00:00.000Z'));
        expect(result.map((p) => p.requestId)).toEqual(['nov2025']);
      });

      it('defaults the year to the current UTC year when only month is given', () => {
        insertRow(db, { request_id: 'mar2026', ...stLouisCoords, date_time_init: '2026-03-10T00:00:00.000Z' });
        insertRow(db, { request_id: 'mar2025', ...stLouisCoords, date_time_init: '2025-03-10T00:00:00.000Z' });

        const result = service.getMapPoints({ month: 3 }, new Date('2026-11-30T12:00:00.000Z'));
        expect(result.map((p) => p.requestId)).toEqual(['mar2026']);
      });

      it('uses explicit year and month over the current date', () => {
        insertRow(db, { request_id: 'jun2025', ...stLouisCoords, date_time_init: '2025-06-10T00:00:00.000Z' });
        insertRow(db, { request_id: 'nov2026', ...stLouisCoords, date_time_init: '2026-11-10T00:00:00.000Z' });

        const result = service.getMapPoints({ year: 2025, month: 6 }, new Date('2026-11-30T12:00:00.000Z'));
        expect(result.map((p) => p.requestId)).toEqual(['jun2025']);
      });

      it('uses UTC, not server-local time, at a month boundary', () => {
        insertRow(db, { request_id: 'dec2026', ...stLouisCoords, date_time_init: '2026-12-01T03:00:00.000Z' });
        insertRow(db, { request_id: 'nov2026', ...stLouisCoords, date_time_init: '2026-11-30T23:00:00.000Z' });

        // 2026-12-01T01:00Z is still Nov 30 in US time zones, but December in UTC.
        const result = service.getMapPoints({}, new Date('2026-12-01T01:00:00.000Z'));
        expect(result.map((p) => p.requestId)).toEqual(['dec2026']);
      });

      it('excludes rows with a null date_time_init', () => {
        insertRow(db, { request_id: 'noDate', ...stLouisCoords, date_time_init: null });

        expect(service.getMapPoints({}, march2025)).toEqual([]);
      });

      it('defaults to the real current date when now is not passed', () => {
        const now = new Date();
        const thisMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 12)).toISOString();
        insertRow(db, { request_id: 'thisMonth', ...stLouisCoords, date_time_init: thisMonth });
        insertRow(db, { request_id: 'old', ...stLouisCoords, date_time_init: '2020-01-01T00:00:00.000Z' });

        const result = service.getMapPoints({});
        expect(result.map((p) => p.requestId)).toEqual(['thisMonth']);
      });
    });
  });
});
