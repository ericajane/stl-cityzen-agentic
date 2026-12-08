import { environment as devEnvironment } from './environment';
import { environment as prodEnvironment } from './environment.prod';

describe('environment map config', () => {
  it.each([
    ['environment.ts', devEnvironment],
    ['environment.prod.ts', prodEnvironment],
  ])('%s defines mapTileUrl and mapAttribution', (_name, env) => {
    expect(typeof env.mapTileUrl).toBe('string');
    expect(env.mapTileUrl).toContain('{z}');
    expect(env.mapTileUrl).toContain('{x}');
    expect(env.mapTileUrl).toContain('{y}');
    expect(typeof env.mapAttribution).toBe('string');
    expect(env.mapAttribution.length).toBeGreaterThan(0);
  });
});
