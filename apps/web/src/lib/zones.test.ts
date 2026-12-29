import { describe, expect, it } from 'vitest';
import { browserZone, searchZones, zoneLabel, zoneList } from './zones.ts';

describe('zones', () => {
  it('names zones in a friendly way', () => {
    expect(zoneLabel('America/New_York')).toBe('Eastern – New York');
    expect(zoneLabel('America/Halifax')).toBe('Atlantic – Halifax');
  });

  it('searches by region name or city', () => {
    const zones = zoneList('America/New_York');
    expect(searchZones(zones, 'eastern new').map((z) => z.zone)).toContain('America/New_York');
    expect(searchZones(zones, 'vancouver').map((z) => z.zone)).toEqual(['America/Vancouver']);
  });

  it('preselects a zone that can be saved', () => {
    expect(browserZone('America/Halifax')).toBe('America/Halifax');
    expect(browserZone('UTC')).toBe('America/New_York');
  });

  it('keeps the current zone even if the browser does not list it', () => {
    expect(zoneList('Asia/Kolkata').some((z) => z.zone === 'Asia/Kolkata')).toBe(true);
  });
});
