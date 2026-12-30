import { Logger } from '@nestjs/common';
import Database from 'better-sqlite3';
import { repairWardGroupAndCode } from './ward-group-code-repair';
import { buildProblemCodeMap, buildGroupMap } from './problem-code-mapping';

function makeDb(): Database.Database {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE csb_requests (
      request_id         TEXT PRIMARY KEY,
      srx                REAL,
      sry                REAL,
      ward               TEXT,
      problem_code       TEXT,
      plain_english_name TEXT,
      group_name         TEXT
    )
  `);
  return db;
}

describe('repairWardGroupAndCode', () => {
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  it('fills ward only for rows missing ward with coordinates present', () => {
    const db = makeDb();
    db.prepare(
      `INSERT INTO csb_requests (request_id, srx, sry, ward) VALUES
       ('r1', -10046885, 4666741, NULL),
       ('r2', -10046885, 4666741, '06'),
       ('r3', NULL, NULL, NULL)`,
    ).run();

    const wardLookup = { lookup: jest.fn().mockReturnValue('09') };
    const result = repairWardGroupAndCode(db, wardLookup, new Map(), new Map());

    expect(result.wardCandidates).toBe(1); // only r1 (r2 already has ward, r3 has no coords)
    expect(result.wardFilled).toBe(1);

    const rows = db.prepare('SELECT request_id, ward FROM csb_requests ORDER BY request_id').all();
    expect(rows).toEqual([
      { request_id: 'r1', ward: '09' },
      { request_id: 'r2', ward: '06' }, // unchanged
      { request_id: 'r3', ward: null }, // unchanged (no coords)
    ]);
  });

  it('repairs a sign-flipped srx before calling wardLookup.lookup (not the raw positive value)', () => {
    const db = makeDb();
    // Positive srx is impossible for St. Louis (always west of the prime
    // meridian) — this is the sign-flipped case repairMercatorPoint() exists
    // to fix, per decision-006 / lesson-bad-coordinate-repair-policy.md.
    db.prepare(
      `INSERT INTO csb_requests (request_id, srx, sry, ward) VALUES ('r1', 10046885, 4666741, NULL)`,
    ).run();

    const wardLookup = { lookup: jest.fn().mockReturnValue('09') };
    const result = repairWardGroupAndCode(db, wardLookup, new Map(), new Map());

    expect(wardLookup.lookup).toHaveBeenCalledWith(-10046885, 4666741);
    expect(result.wardFilled).toBe(1);

    const row = db.prepare('SELECT ward FROM csb_requests WHERE request_id = ?').get('r1');
    expect(row).toEqual({ ward: '09' });
  });

  it('excludes a true 0/0 row (unrepairable) from the ward lookup entirely', () => {
    const db = makeDb();
    db.prepare(
      `INSERT INTO csb_requests (request_id, srx, sry, ward) VALUES ('r1', 0, 0, NULL)`,
    ).run();

    const wardLookup = { lookup: jest.fn().mockReturnValue('09') };
    const result = repairWardGroupAndCode(db, wardLookup, new Map(), new Map());

    // Still counted as a candidate (it had non-null coordinates going in),
    // but the lookup itself is never called since the point is unrepairable,
    // so it can never be filled.
    expect(result.wardCandidates).toBe(1);
    expect(result.wardFilled).toBe(0);
    expect(wardLookup.lookup).not.toHaveBeenCalled();

    const row = db.prepare('SELECT ward FROM csb_requests WHERE request_id = ?').get('r1');
    expect(row).toEqual({ ward: null });
  });

  it('fills group_name only where null and a group is derivable from a known code', () => {
    const db = makeDb();
    db.prepare(
      `INSERT INTO csb_requests (request_id, problem_code, plain_english_name, group_name) VALUES
       ('r1', 'POT', 'Pothole Repair', NULL),
       ('r2', 'POT', 'Pothole Repair', 'Streets'),
       ('r3', 'UNKNOWNCODE', 'Nothing Matches', NULL)`,
    ).run();

    const groupMap = buildGroupMap([{ problemCode: 'POT', groupName: 'Streets' }]);
    const result = repairWardGroupAndCode(db, { lookup: jest.fn() }, new Map([['POT', 'POT']]), groupMap);

    expect(result.groupFilled).toBe(1);
    const rows = db.prepare('SELECT request_id, group_name FROM csb_requests ORDER BY request_id').all();
    expect(rows).toEqual([
      { request_id: 'r1', group_name: 'Streets' },
      { request_id: 'r2', group_name: 'Streets' }, // unchanged
      { request_id: 'r3', group_name: null }, // no group history for this code
    ]);
  });

  it('remaps a numeric problem code with an available CSV mapping', () => {
    const db = makeDb();
    db.prepare(
      `INSERT INTO csb_requests (request_id, problem_code, plain_english_name, group_name) VALUES
       ('r1', '740', 'Weeds/Vacant Building', NULL)`,
    ).run();

    const problemCodeMap = buildProblemCodeMap([
      { problemCode: 'Weeds-Vacant Bldg', plainEnglishName: 'Weeds/Vacant Building' },
    ]);
    const groupMap = buildGroupMap([{ problemCode: 'Weeds-Vacant Bldg', groupName: 'Forestry' }]);

    const result = repairWardGroupAndCode(db, { lookup: jest.fn() }, problemCodeMap, groupMap);

    expect(result.codeRemapped).toBe(1);
    expect(result.groupFilled).toBe(1);

    const row = db.prepare('SELECT problem_code, group_name FROM csb_requests WHERE request_id = ?').get('r1');
    expect(row).toEqual({ problem_code: 'Weeds-Vacant Bldg', group_name: 'Forestry' });
  });

  it('leaves an unmapped numeric code unchanged and logs it', () => {
    const db = makeDb();
    db.prepare(
      `INSERT INTO csb_requests (request_id, problem_code, plain_english_name) VALUES
       ('r1', '999', 'Totally Unmatched Thing')`,
    ).run();

    const result = repairWardGroupAndCode(db, { lookup: jest.fn() }, new Map(), new Map());

    expect(result.codeCandidates).toBe(1);
    expect(result.codeRemapped).toBe(0);
    expect(warnSpy).toHaveBeenCalled();

    const row = db.prepare('SELECT problem_code FROM csb_requests WHERE request_id = ?').get('r1');
    expect(row).toEqual({ problem_code: '999' });
  });

  it('running the repair twice produces the same end state as running it once (idempotent)', () => {
    const db = makeDb();
    db.prepare(
      `INSERT INTO csb_requests (request_id, srx, sry, ward, problem_code, plain_english_name, group_name) VALUES
       ('r1', -10046885, 4666741, NULL, '740', 'Weeds/Vacant Building', NULL),
       ('r2', NULL, NULL, NULL, '999', 'Totally Unmatched Thing', NULL),
       ('r3', -10040000, 4670000, '12', 'POT', 'Pothole Repair', 'Streets')`,
    ).run();

    const problemCodeMap = buildProblemCodeMap([
      { problemCode: 'Weeds-Vacant Bldg', plainEnglishName: 'Weeds/Vacant Building' },
      { problemCode: 'POT', plainEnglishName: 'Pothole Repair' },
    ]);
    const groupMap = buildGroupMap([
      { problemCode: 'Weeds-Vacant Bldg', groupName: 'Forestry' },
      { problemCode: 'POT', groupName: 'Streets' },
    ]);
    const wardLookup = { lookup: jest.fn().mockReturnValue('09') };

    const firstRun = repairWardGroupAndCode(db, wardLookup, problemCodeMap, groupMap);
    const afterFirst = db.prepare('SELECT * FROM csb_requests ORDER BY request_id').all();

    const secondRun = repairWardGroupAndCode(db, wardLookup, problemCodeMap, groupMap);
    const afterSecond = db.prepare('SELECT * FROM csb_requests ORDER BY request_id').all();

    // End state identical after the second run — no double-counting, no
    // corruption, no re-remapping.
    expect(afterSecond).toEqual(afterFirst);

    // Second run should find no new candidates to touch, since everything
    // fillable was already filled and the one unmatched code never becomes
    // a "known CSV code" (so it's correctly excluded from a third remap
    // attempt, matching the documented idempotency rule).
    expect(secondRun.wardFilled).toBe(0);
    expect(secondRun.codeRemapped).toBe(0);
    expect(secondRun.groupFilled).toBe(0);
    expect(secondRun.totalRowsTouched).toBe(0);

    // First run did actual work, for contrast.
    expect(firstRun.totalRowsTouched).toBeGreaterThan(0);
  });

  it('wraps all changes in a single transaction (all-or-nothing on failure)', () => {
    const db = makeDb();
    db.prepare(
      `INSERT INTO csb_requests (request_id, srx, sry, ward) VALUES ('r1', -10046885, 4666741, NULL)`,
    ).run();

    const throwingWardLookup = {
      lookup: jest.fn(() => {
        throw new Error('lookup boom');
      }),
    };

    expect(() => repairWardGroupAndCode(db, throwingWardLookup, new Map(), new Map())).toThrow('lookup boom');

    const row = db.prepare('SELECT ward FROM csb_requests WHERE request_id = ?').get('r1');
    expect(row).toEqual({ ward: null }); // untouched — transaction rolled back
  });
});
