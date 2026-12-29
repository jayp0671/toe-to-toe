/**
 * The five starter routes (docs/PLAN.md §7.3): waypoints with cumulative road-trip miles. Lines
 * between them are drawn as great circles. scripts/gen-routes.ts writes routes/*.geojson from this.
 */
export interface Waypoint {
  city: string;
  lat: number;
  lng: number;
  mile: number;
}

export interface Route {
  id: string;
  name: string;
  waypoints: readonly Waypoint[];
}

const route = (id: string, name: string, points: [string, number, number, number][]): Route => ({
  id,
  name,
  waypoints: points.map(([city, lat, lng, mile]) => ({ city, lat, lng, mile })),
});

export const ROUTES: readonly Route[] = [
  route('nyc-miami', 'New York → Miami', [
    ['New York', 40.713, -74.006, 0],
    ['Philadelphia', 39.953, -75.165, 95],
    ['Baltimore', 39.29, -76.612, 196],
    ['Washington', 38.907, -77.037, 236],
    ['Richmond', 37.541, -77.436, 344],
    ['Raleigh', 35.78, -78.639, 514],
    ['Columbia', 34.001, -81.035, 744],
    ['Savannah', 32.081, -81.091, 900],
    ['Jacksonville', 30.332, -81.656, 1040],
    ['Orlando', 28.538, -81.379, 1180],
    ['West Palm Beach', 26.715, -80.054, 1345],
    ['Miami', 25.762, -80.192, 1415],
  ]),
  route('route-66', 'Route 66', [
    ['Chicago', 41.878, -87.63, 0],
    ['Springfield, IL', 39.782, -89.65, 200],
    ['St. Louis', 38.627, -90.199, 300],
    ['Springfield, MO', 37.209, -93.292, 515],
    ['Tulsa', 36.154, -95.993, 700],
    ['Oklahoma City', 35.468, -97.516, 805],
    ['Amarillo', 35.222, -101.831, 1065],
    ['Santa Fe', 35.687, -105.938, 1345],
    ['Albuquerque', 35.084, -106.65, 1410],
    ['Flagstaff', 35.198, -111.651, 1735],
    ['Barstow', 34.899, -117.023, 2065],
    ['Santa Monica', 34.019, -118.491, 2278],
  ]),
  route('iceland-ring', 'Iceland Ring Road', [
    ['Reykjavík', 64.147, -21.943, 0],
    ['Borgarnes', 64.538, -21.921, 46],
    ['Blönduós', 65.66, -20.279, 153],
    ['Akureyri', 65.683, -18.09, 241],
    ['Mývatn', 65.6, -16.996, 297],
    ['Egilsstaðir', 65.267, -14.394, 402],
    ['Höfn', 64.254, -15.208, 558],
    ['Vík', 63.419, -19.006, 728],
    ['Selfoss', 63.933, -21.003, 807],
    ['Reykjavík', 64.147, -21.943, 843],
  ]),
  route('coast-to-coast', 'Coast to Coast USA', [
    ['New York', 40.713, -74.006, 0],
    ['Pittsburgh', 40.441, -79.996, 370],
    ['Columbus', 39.961, -82.999, 555],
    ['Indianapolis', 39.768, -86.158, 730],
    ['St. Louis', 38.627, -90.199, 975],
    ['Kansas City', 39.1, -94.579, 1223],
    ['Denver', 39.739, -104.99, 1828],
    ['Salt Lake City', 40.761, -111.891, 2348],
    ['Reno', 39.53, -119.814, 2866],
    ['San Francisco', 37.775, -122.419, 3085],
  ]),
  route('around-the-world', 'Around the World', [
    ['New York', 40.713, -74.006, 0],
    ['Reykjavík', 64.147, -21.943, 2600],
    ['London', 51.507, -0.128, 3780],
    ['Paris', 48.857, 2.352, 3995],
    ['Rome', 41.903, 12.496, 4685],
    ['Istanbul', 41.008, 28.978, 5540],
    ['Dubai', 25.205, 55.271, 7400],
    ['Delhi', 28.614, 77.209, 8760],
    ['Bangkok', 13.756, 100.502, 10570],
    ['Tokyo', 35.677, 139.65, 13440],
    ['Honolulu', 21.307, -157.858, 17300],
    ['San Francisco', 37.775, -122.419, 19700],
    ['Chicago', 41.878, -87.63, 21550],
    ['New York', 40.713, -74.006, 22260],
  ]),
];
