/** jobs-tick: move each crew's marker from locked days and announce passed cities once (§7.3). */
import { journeyProgress, ROUTES } from '../../../packages/engine/src/index.ts';
import type { Db } from './db.ts';

export async function runJourneys(db: Db): Promise<void> {
  const journeys = await db.rpc('journey_sync');
  if (journeys.error) throw new Error(journeys.error.message);
  for (const journey of journeys.data) {
    const route = ROUTES.find((r) => r.id === journey.route_id);
    if (!route) continue;
    const progress = journeyProgress(route, journey.meters);
    const applied = await db.rpc('journey_apply', {
      p_journey_id: journey.journey_id,
      p_milestones: progress.passed.map(({ city, mile }) => ({ city, mile })),
      p_completed: progress.complete,
    });
    if (applied.error) throw new Error(applied.error.message);
  }
}
