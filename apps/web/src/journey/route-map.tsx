import { routeLine, routePoint, type Route } from '@t2t/engine';
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { RouteSvg } from './route-svg.tsx';

// MapLibre's worker has to be built as its own file.
maplibregl.setWorkerUrl(workerUrl);

/** Free OpenFreeMap tiles: no key, no cost. */
const STYLE = 'https://tiles.openfreemap.org/styles/dark';

/** A design token's value, because the map can't read CSS variables. */
const token = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export default function RouteMap({ route, miles }: { route: Route; miles: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!box.current) return;
    let map: maplibregl.Map;
    let loaded = false;
    // A map that never loads (blocked tiles, a dead worker) also falls back.
    const timeout = setTimeout(() => !loaded && setFailed(true), 10_000);
    try {
      const line = routeLine(route);
      const bounds = line.reduce(
        (b, p) => b.extend(p),
        new maplibregl.LngLatBounds(line[0], line[0]),
      );
      map = new maplibregl.Map({
        container: box.current,
        style: STYLE,
        bounds,
        fitBoundsOptions: { padding: 24 },
        attributionControl: { compact: true },
      });
      map.on('error', () => {
        if (!loaded) setFailed(true);
      });
      map.on('load', () => {
        loaded = true;
        const volt = token('--accent');
        map.addSource('route', {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: line },
          },
        });
        map.addLayer({
          id: 'route',
          type: 'line',
          source: 'route',
          paint: { 'line-color': volt, 'line-width': 3 },
        });
        for (const w of route.waypoints) {
          const dot = document.createElement('div');
          dot.className = 'size-3 rounded-full border-2 border-accent';
          dot.classList.add(w.mile <= miles ? 'bg-accent' : 'bg-surface');
          dot.title = w.city;
          new maplibregl.Marker({ element: dot }).setLngLat([w.lng, w.lat]).addTo(map);
        }
        new maplibregl.Marker({ color: token('--you') })
          .setLngLat(routePoint(route, miles))
          .addTo(map);
      });
    } catch {
      // No WebGL.
      clearTimeout(timeout);
      queueMicrotask(() => setFailed(true));
      return;
    }
    return () => {
      clearTimeout(timeout);
      map.remove();
    };
  }, [route, miles]);

  if (failed) return <RouteSvg route={route} miles={miles} />;
  return (
    <div
      ref={box}
      role="img"
      aria-label={`${route.name} map with the crew marker`}
      className="rounded-card h-full w-full overflow-hidden"
    />
  );
}
