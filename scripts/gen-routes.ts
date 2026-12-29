/** pnpm gen:routes — writes routes/<id>.geojson from the waypoints in packages/engine/src/routes.ts. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { routeLine } from '../packages/engine/src/journey.ts';
import { ROUTES } from '../packages/engine/src/routes.ts';

mkdirSync('routes', { recursive: true });
const round = (n: number) => Math.round(n * 1000) / 1000;

for (const route of ROUTES) {
  const features = [
    {
      type: 'Feature',
      properties: { id: route.id, name: route.name, miles: route.waypoints.at(-1)?.mile },
      geometry: {
        type: 'LineString',
        coordinates: routeLine(route).map(([lng, lat]) => [round(lng), round(lat)]),
      },
    },
    ...route.waypoints.map((w) => ({
      type: 'Feature',
      properties: { city: w.city, mile: w.mile },
      geometry: { type: 'Point', coordinates: [w.lng, w.lat] },
    })),
  ];
  writeFileSync(
    `routes/${route.id}.geojson`,
    `${JSON.stringify({ type: 'FeatureCollection', features })}\n`,
  );
  console.log(`routes/${route.id}.geojson`);
}
