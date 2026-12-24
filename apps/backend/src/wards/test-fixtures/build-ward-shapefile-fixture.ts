/**
 * Builds a small, hand-constructed synthetic ESRI Shapefile (.shp) + DBF
 * (.dbf) pair for unit-testing WardLookupService, in lieu of a real ward
 * boundary shapefile (source/license still unconfirmed — see
 * .memory/project/decisions/decision-017.md). NOT used in production; the
 * production path (WARDS_DIR) is left untouched by this fixture.
 *
 * Builds two square polygons in Missouri State Plane East (NAD83, US ft),
 * the same projection NeighborhoodLookupService/WardLookupService expect:
 *   - Ward "01": a 1000x1000 ft square with corners (0,0)-(1000,1000).
 *   - Ward "02": a 1000x1000 ft square with corners (1000,0)-(2000,1000),
 *     sharing the x=1000 boundary edge with ward 01.
 *
 * Together the two squares form the rectangle (0,0)-(2000,1000) — their
 * union. This union's perimeter, apart from the shared internal x=1000 edge
 * between the two wards, stands in for the city's OUTER boundary in tests:
 * a point just past that perimeter (e.g. x=2000.01 or y=-0.01, well away
 * from the shared internal edge) has plausible-looking coordinates but
 * falls outside every fixture polygon, exercising the same "outside the
 * city" null-resolution path a real 14-ward map's outer edge would. See
 * ward-lookup.service.spec.ts's "OUTER edge of the city" tests, which are
 * distinct from (a) the "far outside both polygons" case and (b) the
 * internal ward-01/ward-02 shared-edge case.
 *
 * The DBF attribute field holding the ward number is named WARD_NUM,
 * matching WardLookupService.WARD_NUMBER_FIELD — this is a fixture-only
 * convention; the real shapefile's field name is unconfirmed (open question).
 */

type Ring = [number, number][];

function buildShp(polygons: Ring[][]): Buffer {
  // Each polygon record: shape type (4) + bbox (32) + numParts (4) +
  // numPoints (4) + parts array (4*numParts) + points (16*numPoints)
  const records: Buffer[] = [];

  for (const rings of polygons) {
    const allPoints = rings.flat();
    const numParts = rings.length;
    const numPoints = allPoints.length;

    const xs = allPoints.map((p) => p[0]);
    const ys = allPoints.map((p) => p[1]);
    const bbox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];

    const contentSize = 4 + 32 + 4 + 4 + 4 * numParts + 16 * numPoints;
    const content = Buffer.alloc(contentSize);
    let pos = 0;
    content.writeInt32LE(5, pos); pos += 4; // shape type: Polygon
    for (const b of bbox) { content.writeDoubleLE(b, pos); pos += 8; }
    content.writeInt32LE(numParts, pos); pos += 4;
    content.writeInt32LE(numPoints, pos); pos += 4;

    let partStart = 0;
    for (const ring of rings) {
      content.writeInt32LE(partStart, pos); pos += 4;
      partStart += ring.length;
    }
    for (const [x, y] of allPoints) {
      content.writeDoubleLE(x, pos); pos += 8;
      content.writeDoubleLE(y, pos); pos += 8;
    }

    // Record header: record number (4, BE) + content length in 16-bit words (4, BE)
    const recordHeader = Buffer.alloc(8);
    recordHeader.writeInt32BE(records.length + 1, 0);
    recordHeader.writeInt32BE(contentSize / 2, 4);

    records.push(Buffer.concat([recordHeader, content]));
  }

  const body = Buffer.concat(records);
  const fileHeader = Buffer.alloc(100); // content doesn't need to be byte-accurate for this parser
  const fileLengthWords = (100 + body.length) / 2;
  fileHeader.writeInt32BE(9994, 0); // file code
  fileHeader.writeInt32BE(fileLengthWords, 24);
  fileHeader.writeInt32LE(1000, 28); // version

  return Buffer.concat([fileHeader, body]);
}

function buildDbf(records: { WARD_NUM: string }[]): Buffer {
  const fieldName = 'WARD_NUM';
  const fieldLen = 10;
  const headerSize = 32 + 32 + 1; // file header + 1 field descriptor + terminator
  const recordSize = 1 + fieldLen; // deletion flag + field

  const header = Buffer.alloc(32);
  header.writeUInt8(0x03, 0); // version
  header.writeUInt32LE(records.length, 4);
  header.writeUInt16LE(headerSize, 8);
  header.writeUInt16LE(recordSize, 10);

  const fieldDescriptor = Buffer.alloc(32);
  fieldDescriptor.write(fieldName, 0, 'ascii');
  fieldDescriptor.write('C', 11, 'ascii'); // character type
  fieldDescriptor.writeUInt8(fieldLen, 16);

  const terminator = Buffer.from([0x0d]);

  const recordBufs = records.map((r) => {
    const buf = Buffer.alloc(recordSize, 0x20); // space-padded
    buf.writeUInt8(0x20, 0); // not deleted
    buf.write(r.WARD_NUM.padEnd(fieldLen, ' '), 1, 'ascii');
    return buf;
  });

  return Buffer.concat([header, fieldDescriptor, terminator, ...recordBufs]);
}

/**
 * Returns { shp, dbf } buffers for the synthetic two-ward fixture described
 * above. Ward "01": square (0,0)-(1000,1000). Ward "02": square
 * (1000,0)-(2000,1000) (adjacent, sharing the x=1000 edge with ward 01).
 */
export function buildWardShapefileFixture(): { shp: Buffer; dbf: Buffer } {
  const ward01: Ring = [[0, 0], [1000, 0], [1000, 1000], [0, 1000], [0, 0]];
  const ward02: Ring = [[1000, 0], [2000, 0], [2000, 1000], [1000, 1000], [1000, 0]];

  const shp = buildShp([[ward01], [ward02]]);
  const dbf = buildDbf([{ WARD_NUM: '1' }, { WARD_NUM: '2' }]);

  return { shp, dbf };
}
