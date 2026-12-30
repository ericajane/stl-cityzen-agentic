import Database from 'better-sqlite3';
import { CSV_ONLY_COLUMNS, repairCsvOnlyColumns } from './csv-column-repair';

function makeDb(): Database.Database {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE csb_requests (
      request_id TEXT PRIMARY KEY,
      status TEXT,
      date_time_closed TEXT,
      ward TEXT,
      group_name TEXT,
      ${Object.values(CSV_ONLY_COLUMNS).map((col) => `${col} TEXT`).join(',\n      ')}
    )
  `);
  return db;
}

const csvRecord = (overrides: Record<string, string> = {}) => ({
  REQUESTID: '100',
  STATUS: 'OPEN',
  DATETIMECLOSED: '',
  CALLERTYPE: 'Phone',
  CITY: 'St. Louis',
  GROUP: 'Streets',
  WARD: '6',
  EXPLANATION: 'Referred',
  ...overrides,
});

const selectRow = (db: Database.Database, id: string) =>
  db.prepare('SELECT * FROM csb_requests WHERE request_id = ?').get(id) as Record<string, unknown>;

describe('repairCsvOnlyColumns', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = makeDb();
  });

  afterEach(() => db.close());

  it('fills CSV-only columns that the sync nulled', () => {
    db.prepare("INSERT INTO csb_requests (request_id, status) VALUES ('100', 'CLOSED')").run();

    const result = repairCsvOnlyColumns(db, [csvRecord()]);

    expect(result).toEqual({ examined: 1, repaired: 1, skippedNoId: 0 });
    expect(selectRow(db, '100')).toMatchObject({
      caller_type: 'Phone',
      city: 'St. Louis',
      explanation: 'Referred',
    });
  });

  it('does not touch API-sourced columns like status or date_time_closed', () => {
    db.prepare(`INSERT INTO csb_requests (request_id, status, date_time_closed)
                VALUES ('100', 'CLOSED', '2026-11-01T00:00:00Z')`).run();

    repairCsvOnlyColumns(db, [csvRecord({ STATUS: 'OPEN' })]);

    expect(selectRow(db, '100')).toMatchObject({ status: 'CLOSED', date_time_closed: '2026-11-01T00:00:00Z' });
  });

  it('does not touch ward or group_name (DATA-1 moved ownership of these to ward-group-code-repair.ts)', () => {
    db.prepare(`INSERT INTO csb_requests (request_id, ward, group_name)
                VALUES ('100', NULL, NULL)`).run();

    repairCsvOnlyColumns(db, [csvRecord({ WARD: '6', GROUP: 'Streets' })]);

    // Even though the CSV record carries WARD/GROUP, this tool no longer
    // owns those columns — they stay null here (ward-group-code-repair.ts's
    // job), confirming CSV_ONLY_COLUMNS no longer includes them.
    expect(selectRow(db, '100')).toMatchObject({ ward: null, group_name: null });
    expect(CSV_ONLY_COLUMNS).not.toHaveProperty('WARD');
    expect(CSV_ONLY_COLUMNS).not.toHaveProperty('GROUP');
  });

  it('never overwrites a CSV-only column that already has a value', () => {
    db.prepare("INSERT INTO csb_requests (request_id, explanation) VALUES ('100', 'Already set')").run();

    repairCsvOnlyColumns(db, [csvRecord({ EXPLANATION: 'New explanation' })]);

    expect(selectRow(db, '100')).toMatchObject({ explanation: 'Already set' });
  });

  it('does not count a row as repaired when nothing was null', () => {
    db.prepare(`INSERT INTO csb_requests (request_id, caller_type, city, explanation)
                VALUES ('100', 'Phone', 'St. Louis', 'Referred')`).run();

    const result = repairCsvOnlyColumns(db, [csvRecord()]);

    expect(result.repaired).toBe(0);
  });

  it('does not count a row as repaired when the CSV value is also empty', () => {
    db.prepare("INSERT INTO csb_requests (request_id, caller_type, city, explanation) VALUES ('100', 'Phone', 'St. Louis', 'Referred')").run();

    // Every other CSV-only column is null in the DB, but the CSV has nothing for them either.
    const result = repairCsvOnlyColumns(db, [csvRecord({ PARENT_ID: '', DATECANCELLED: '   ' })]);

    expect(result.repaired).toBe(0);
    expect(selectRow(db, '100')['parent_id']).toBeNull();
  });

  it('ignores CSV records whose request is not in the DB (does not insert)', () => {
    const result = repairCsvOnlyColumns(db, [csvRecord({ REQUESTID: '999' })]);

    expect(result.repaired).toBe(0);
    expect(db.prepare('SELECT COUNT(*) AS n FROM csb_requests').get()).toEqual({ n: 0 });
  });

  it('skips CSV records with a missing or blank REQUESTID', () => {
    const result = repairCsvOnlyColumns(db, [
      csvRecord({ REQUESTID: '' }),
      { ...csvRecord(), REQUESTID: undefined },
    ]);

    expect(result).toEqual({ examined: 2, repaired: 0, skippedNoId: 2 });
  });

  it('is idempotent', () => {
    db.prepare("INSERT INTO csb_requests (request_id) VALUES ('100')").run();

    expect(repairCsvOnlyColumns(db, [csvRecord()]).repaired).toBe(1);
    expect(repairCsvOnlyColumns(db, [csvRecord()]).repaired).toBe(0);
  });
});
