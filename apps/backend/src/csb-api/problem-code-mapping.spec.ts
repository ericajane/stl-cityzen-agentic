import { Logger } from '@nestjs/common';
import { buildProblemCodeMap, buildGroupMap, resolveProblemCode } from './problem-code-mapping';

describe('buildProblemCodeMap', () => {
  it('matches a numeric code to a CSV code by plain_english_name', () => {
    const map = buildProblemCodeMap([
      { problemCode: 'Weeds-Vacant Bldg', plainEnglishName: 'Weeds/Vacant Building' },
    ]);
    expect(map.get('weeds/vacant building')).toBe('Weeds-Vacant Bldg');
  });

  it('is keyed by case/whitespace-folded name so differences still match', () => {
    const map = buildProblemCodeMap([
      { problemCode: 'POT', plainEnglishName: '  Pothole Repair  ' },
    ]);
    expect(map.get('pothole repair')).toBe('POT');
  });

  it('produces an empty map for empty input without throwing', () => {
    expect(() => buildProblemCodeMap([])).not.toThrow();
    expect(buildProblemCodeMap([]).size).toBe(0);
  });

  it('skips rows with an empty plain_english_name', () => {
    const map = buildProblemCodeMap([{ problemCode: 'X', plainEnglishName: '' }]);
    expect(map.size).toBe(0);
  });

  it('keeps the first code seen for a given name (does not overwrite)', () => {
    const map = buildProblemCodeMap([
      { problemCode: 'FIRST', plainEnglishName: 'Graffiti Removal' },
      { problemCode: 'SECOND', plainEnglishName: 'Graffiti Removal' },
    ]);
    expect(map.get('graffiti removal')).toBe('FIRST');
  });
});

describe('resolveProblemCode', () => {
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  it('returns the matched CSV code when the name matches', () => {
    const csvMap = buildProblemCodeMap([
      { problemCode: 'Weeds-Vacant Bldg', plainEnglishName: 'Weeds/Vacant Building' },
    ]);
    expect(resolveProblemCode('740', 'Weeds/Vacant Building', csvMap)).toBe('Weeds-Vacant Bldg');
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('matches ignoring case and surrounding whitespace', () => {
    const csvMap = buildProblemCodeMap([
      { problemCode: 'POT', plainEnglishName: 'Pothole Repair' },
    ]);
    expect(resolveProblemCode('500', '  pothole repair  ', csvMap)).toBe('POT');
  });

  it('keeps the numeric code as-is and logs a warning when there is no match', () => {
    const csvMap = buildProblemCodeMap([]);
    const result = resolveProblemCode('999', 'Totally Unknown Thing', csvMap);
    expect(result).toBe('999');
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0][0]).toContain('999');
    expect(warnSpy.mock.calls[0][0]).toContain('Totally Unknown Thing');
  });

  it('keeps the numeric code and logs when plainEnglishName is null', () => {
    const csvMap = buildProblemCodeMap([]);
    const result = resolveProblemCode('123', null, csvMap);
    expect(result).toBe('123');
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0][0]).toContain('123');
  });
});

describe('buildGroupMap', () => {
  it('maps a code with exactly one distinct associated group', () => {
    const map = buildGroupMap([
      { problemCode: 'POT', groupName: 'Streets' },
      { problemCode: 'POT', groupName: 'Streets' },
    ]);
    expect(map.get('POT')).toBe('Streets');
  });

  it('maps a code with two distinct associated groups to null (ambiguous)', () => {
    const map = buildGroupMap([
      { problemCode: 'AMBIG', groupName: 'Streets' },
      { problemCode: 'AMBIG', groupName: 'Parks' },
    ]);
    expect(map.get('AMBIG')).toBeNull();
  });

  it('leaves a code with no group history absent from the map', () => {
    const map = buildGroupMap([{ problemCode: 'POT', groupName: 'Streets' }]);
    expect(map.has('NOHISTORY')).toBe(false);
    expect(map.get('NOHISTORY')).toBeUndefined();
  });

  it('produces an empty map for empty input without throwing', () => {
    expect(() => buildGroupMap([])).not.toThrow();
    expect(buildGroupMap([]).size).toBe(0);
  });

  it('skips rows with a null/empty groupName or problemCode', () => {
    const map = buildGroupMap([
      { problemCode: 'POT', groupName: '' },
      { problemCode: '', groupName: 'Streets' },
    ]);
    expect(map.size).toBe(0);
  });
});
