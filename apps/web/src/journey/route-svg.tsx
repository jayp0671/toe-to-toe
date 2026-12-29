import { routeLine, routePoint, type Route } from '@t2t/engine';

/** The map without a map: the route drawn as SVG, when tiles or WebGL are unavailable. */
export function RouteSvg({ route, miles }: { route: Route; miles: number }) {
  const line = routeLine(route);
  const lngs = line.map((p) => p[0]);
  const lats = line.map((p) => p[1]);
  const [minX, maxX] = [Math.min(...lngs), Math.max(...lngs)];
  const [minY, maxY] = [Math.min(...lats), Math.max(...lats)];
  const scale = Math.min(300 / (maxX - minX || 1), 200 / (maxY - minY || 1));
  const x = (lng: number) => 10 + (lng - minX) * scale + (300 - (maxX - minX) * scale) / 2;
  const y = (lat: number) => 10 + (maxY - lat) * scale + (200 - (maxY - minY) * scale) / 2;
  const path = line.map(([lng, lat]) => `${x(lng).toFixed(1)},${y(lat).toFixed(1)}`).join(' ');
  const [lng, lat] = routePoint(route, miles);
  // The same wrap as the line, for routes that cross the date line.
  const markerX = lng + 360 * Math.round(((minX + maxX) / 2 - lng) / 360);
  return (
    <svg
      viewBox="0 0 320 220"
      role="img"
      aria-label={`${route.name} route with the crew marker`}
      className="rounded-card bg-surface h-full w-full"
    >
      <polyline points={path} fill="none" stroke="var(--accent-text)" strokeWidth={2} />
      {route.waypoints.map((w) => (
        <circle
          key={`${w.city}${w.mile}`}
          cx={x(w.lng)}
          cy={y(w.lat)}
          r={3.5}
          fill={w.mile <= miles ? 'var(--accent-text)' : 'var(--surface)'}
          stroke="var(--accent-text)"
        />
      ))}
      <circle cx={x(markerX)} cy={y(lat)} r={7} fill="var(--you)" stroke="var(--text)" />
    </svg>
  );
}
