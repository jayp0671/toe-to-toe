/* eslint-disable @typescript-eslint/no-non-null-assertion -- indexes are within the fixed waypoint lists */
import type { Route, Waypoint } from './routes.ts';

/** Where the crew is on a route (docs/PLAN.md §7.3). Distance is whole metres, shown in miles. */
export const METERS_PER_MILE = 1609.344;

export interface JourneyProgress {
  /** Miles along the route, never past its end. */
  miles: number;
  totalMiles: number;
  /** Cities reached after the start, in route order. */
  passed: Waypoint[];
  next: Waypoint | null;
  complete: boolean;
}

export function journeyProgress(route: Route, meters: number): JourneyProgress {
  const totalMiles = route.waypoints.at(-1)?.mile ?? 0;
  const miles = Math.min(meters / METERS_PER_MILE, totalMiles);
  // Integer comparison, so reaching a city exactly never depends on float division.
  const reached = (w: Waypoint) => meters * 1000 >= w.mile * 1_609_344;
  const cities = route.waypoints.slice(1);
  return {
    miles,
    totalMiles,
    passed: cities.filter(reached),
    next: cities.find((w) => !reached(w)) ?? null,
    complete: cities.every(reached),
  };
}

type LngLat = [number, number];
const RAD = Math.PI / 180;

/** A point the fraction `t` of the way along the great circle from a to b. */
function between(a: Waypoint, b: Waypoint, t: number): LngLat {
  if (t <= 0) return [a.lng, a.lat];
  if (t >= 1) return [b.lng, b.lat];
  const vector = (w: Waypoint) => [
    Math.cos(w.lat * RAD) * Math.cos(w.lng * RAD),
    Math.cos(w.lat * RAD) * Math.sin(w.lng * RAD),
    Math.sin(w.lat * RAD),
  ];
  const [u, v] = [vector(a), vector(b)];
  const angle = Math.acos(Math.min(1, u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!));
  if (angle === 0) return [a.lng, a.lat];
  const [p, q] = [Math.sin((1 - t) * angle), Math.sin(t * angle)];
  const [x, y, z] = [0, 1, 2].map((i) => (p * u[i]! + q * v[i]!) / Math.sin(angle));
  return [Math.atan2(y!, x!) / RAD, Math.atan2(z!, Math.hypot(x!, y!)) / RAD];
}

/** [lng, lat] of the marker at `miles`. */
export function routePoint(route: Route, miles: number): LngLat {
  const points = route.waypoints;
  const end = points.findIndex((w) => w.mile >= miles);
  const to = points[end === -1 ? points.length - 1 : Math.max(end, 1)]!;
  const from = points[points.indexOf(to) - 1]!;
  return between(from, to, (miles - from.mile) / (to.mile - from.mile));
}

/** The route as a GeoJSON-ready line. Longitudes keep running past ±180 so it never wraps back. */
export function routeLine(route: Route, stepsPerLeg = 32): LngLat[] {
  const line: LngLat[] = [];
  for (let i = 1; i < route.waypoints.length; i++) {
    for (let s = i === 1 ? 0 : 1; s <= stepsPerLeg; s++) {
      line.push(between(route.waypoints[i - 1]!, route.waypoints[i]!, s / stepsPerLeg));
    }
  }
  for (let i = 1; i < line.length; i++) {
    const [lng, lat] = line[i]!;
    const previous = line[i - 1]![0];
    line[i] = [lng + 360 * Math.round((previous - lng) / 360), lat];
  }
  return line;
}
