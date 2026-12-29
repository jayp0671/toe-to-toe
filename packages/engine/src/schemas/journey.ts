import { z } from 'zod';
import { ROUTES } from '../routes.ts';

/** POST /api/journey/start (docs/PLAN.md §7.3): the commissioner picks a route. */
export const journeyStartSchema = z.object({
  crew_id: z.guid(),
  route_id: z.string().refine((id) => ROUTES.some((r) => r.id === id), 'Pick a route.'),
});
