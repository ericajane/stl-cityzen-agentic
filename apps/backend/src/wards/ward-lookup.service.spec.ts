import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import proj4 from 'proj4';
import { WardLookupService } from './ward-lookup.service';
import { buildWardShapefileFixture } from './test-fixtures/build-ward-shapefile-fixture';

/**
 * These tests run entirely against a synthetic, hand-built shapefile fixture
 * (see build-ward-shapefile-fixture.ts), NOT a real ward boundary file. No
 * real production ward shapefile exists in the repo yet — its source and
 * license are still unconfirmed (see decision-017.md). data/wards/ is
 * intentionally left empty; WARDS_DIR is config-ready to receive the real
 * file later with no code changes.
 */

// Mirrors the projection constants in ward-lookup.service.ts, so tests can
// derive the expected Web Mercator point for a known State-Plane coordinate
// without reaching into the service's private fields.
const STATE_PLANE_EAST =
  '+proj=tmerc +lat_0=35.83333333333334 +lon_0=-90.5 ' +
  '+k=0.9999333333333333 +x_0=250000 +y_0=0 +datum=NAD83 +units=us-ft +no_defs';
const WEB_MERCATOR =
  '+proj=merc +a=6378137 +b=6378137 +lat_ts=0 +lon_0=0 ' +
  '+x_0=0 +y_0=0 +k=1 +units=m +nadgrids=@null +wktext +no_defs';
const toMercator = proj4(STATE_PLANE_EAST, WEB_MERCATOR);

function statePlaneToMercator(x: number, y: number): [number, number] {
  return toMercator.forward([x, y]) as [number, number];
}

function writeFixtureToTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ward-fixture-'));
  const { shp, dbf } = buildWardShapefileFixture();
  fs.writeFileSync(path.join(dir, 'Wards.shp'), shp);
  fs.writeFileSync(path.join(dir, 'Wards.dbf'), dbf);
  return dir;
}

function buildService(dir?: string): WardLookupService {
  const svc = new WardLookupService();
  if (dir !== undefined) process.env['WARDS_DIR'] = dir;
  svc.onModuleInit();
  if (dir !== undefined) delete process.env['WARDS_DIR'];
  return svc;
}

describe('WardLookupService', () => {
  describe('when shapefile is missing', () => {
    it('disables lookup gracefully and returns null for everything', () => {
      const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ward-empty-'));
      const svc = buildService(emptyDir);
      expect(svc.lookup(500, 500)).toBeNull();
    });
  });

  describe('with synthetic fixture shapefile', () => {
    let svc: WardLookupService;
    let fixtureDir: string;

    beforeAll(() => {
      fixtureDir = writeFixtureToTempDir();
      svc = buildService(fixtureDir);
    });

    it('loads 2 ward polygons from the fixture', () => {
      expect((svc as unknown as { polygons: unknown[] }).polygons).toHaveLength(2);
    });

    it('identifies ward 01 for a point clearly inside its polygon', () => {
      // Ward 01 fixture polygon: (0,0)-(1000,1000) in State Plane ft.
      const [mx, my] = statePlaneToMercator(500, 500);
      expect(svc.lookup(mx, my)).toBe('01');
    });

    it('identifies ward 02 for a point clearly inside its polygon', () => {
      // Ward 02 fixture polygon: (1000,0)-(2000,1000) in State Plane ft.
      const [mx, my] = statePlaneToMercator(1500, 500);
      expect(svc.lookup(mx, my)).toBe('02');
    });

    it('returns null for a point far outside both polygons (not near any city boundary)', () => {
      const [mx, my] = statePlaneToMercator(-5000, -5000);
      expect(svc.lookup(mx, my)).toBeNull();
    });

    it('resolves a point just on the ward-02 side of the shared boundary edge to ward 02 (not null)', () => {
      // Just inside ward 02's side of the shared x=1000 edge, to get a
      // deterministic raycast result rather than relying on exact-boundary
      // floating-point behavior. This is an INTERNAL ward-to-ward boundary
      // (ward 01 / ward 02), distinct from the OUTER city-boundary case below.
      const [mx, my] = statePlaneToMercator(1000.01, 500);
      expect(svc.lookup(mx, my)).toBe('02');
    });

    it('returns null for a point just outside the OUTER edge of the city (union of all ward polygons)', () => {
      // The fixture's two wards together form the rectangle (0,0)-(2000,1000)
      // in State Plane ft — this rectangle's perimeter (other than the
      // shared x=1000 internal edge) stands in for the city's outer
      // boundary. A point just past that outer edge (x=2000.01, well within
      // the y range, so this is NOT the far-away case above and NOT the
      // internal ward-01/ward-02 edge) has valid-looking coordinates but
      // must resolve to null, since it falls outside the union of all
      // ward polygons entirely — simulating a point just beyond city limits.
      const [mx, my] = statePlaneToMercator(2000.01, 500);
      expect(svc.lookup(mx, my)).toBeNull();
    });

    it('returns null for a point just outside the OUTER edge of the city along the bottom boundary', () => {
      // Same idea along the y=0 outer edge (bottom of both wards), covering
      // the boundary on a different side of the union rectangle than the
      // x=2000 case above.
      const [mx, my] = statePlaneToMercator(500, -0.01);
      expect(svc.lookup(mx, my)).toBeNull();
    });

    it('returns null for missing/null coordinates', () => {
      expect(svc.lookup(null, 500)).toBeNull();
      expect(svc.lookup(500, null)).toBeNull();
      expect(svc.lookup(null, null)).toBeNull();
      expect(svc.lookup(undefined, undefined)).toBeNull();
    });
  });

  describe('parseDbf()', () => {
    it('parses the WARD_NUM attribute field from the fixture', () => {
      const { dbf } = buildWardShapefileFixture();
      const svc = new WardLookupService();
      const records = svc.parseDbf(dbf);
      expect(records).toHaveLength(2);
      expect(records[0]['WARD_NUM']).toBe('1');
      expect(records[1]['WARD_NUM']).toBe('2');
    });
  });

  describe('parseShp()', () => {
    it('parses 2 polygon geometries from the fixture', () => {
      const { shp } = buildWardShapefileFixture();
      const svc = new WardLookupService();
      const geometries = svc.parseShp(shp);
      expect(geometries).toHaveLength(2);
      for (const rings of geometries) {
        expect(rings.length).toBeGreaterThanOrEqual(1);
        expect(rings[0].length).toBeGreaterThan(2);
      }
    });
  });
});
