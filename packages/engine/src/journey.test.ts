/* eslint-disable @typescript-eslint/no-non-null-assertion -- fixed data */
import { describe, expect, it } from 'vitest';
import { journeyProgress, METERS_PER_MILE, routeLine, routePoint } from './journey.ts';
import { ROUTES } from './routes.ts';

const nyc = ROUTES[0]!;
const meters = (miles: number) => Math.ceil(miles * METERS_PER_MILE);

describe('Group Journey (§7.3)', () => {
  it('has the five starter routes with rising miles', () => {
    expect(ROUTES.map((r) => r.name)).toEqual([
      'New York → Miami',
      'Route 66',
      'Iceland Ring Road',
      'Coast to Coast USA',
      'Around the World',
    ]);
    for (const r of ROUTES) {
      const miles = r.waypoints.map((w) => w.mile);
      expect(miles).toEqual([...miles].sort((a, b) => a - b));
      expect(miles[0]).toBe(0);
    }
  });

  it('starts at the first city with nothing passed', () => {
    const p = journeyProgress(nyc, 0);
    expect(p.miles).toBe(0);
    expect(p.passed).toEqual([]);
    expect(p.next?.city).toBe('Philadelphia');
    expect(p.complete).toBe(false);
  });

  it('passes a city exactly at its mile, not before', () => {
    expect(journeyProgress(nyc, meters(95) - 1).passed).toEqual([]);
    const p = journeyProgress(nyc, meters(95));
    expect(p.passed.map((w) => w.city)).toEqual(['Philadelphia']);
    expect(p.next?.city).toBe('Baltimore');
  });

  it('completes at the last city and stops there', () => {
    const p = journeyProgress(nyc, meters(5000));
    expect(p.complete).toBe(true);
    expect(p.miles).toBe(1415);
    expect(p.totalMiles).toBe(1415);
    expect(p.next).toBeNull();
  });

  it('places the marker on the line and follows great circles', () => {
    expect(routePoint(nyc, 0)).toEqual([-74.006, 40.713]);
    expect(routePoint(nyc, 9999)).toEqual([-80.192, 25.762]);
    const [lng, lat] = routePoint(nyc, 47.5);
    expect(lat).toBeLessThan(40.713);
    expect(lat).toBeGreaterThan(39.953);
    expect(lng).toBeLessThan(-74.006);
    expect(routeLine(nyc).length).toBeGreaterThan(nyc.waypoints.length);
  });

  it('keeps longitudes continuous across the date line', () => {
    const line = routeLine(ROUTES[4]!);
    for (let i = 1; i < line.length; i++) {
      expect(Math.abs(line[i]![0] - line[i - 1]![0])).toBeLessThan(180);
    }
  });
});
