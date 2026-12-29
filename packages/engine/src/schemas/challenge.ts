import { z } from 'zod';
import { ScoringConfigSchema } from './scoring.ts';

/** POST /api/challenge/* (docs/PLAN.md §7.2). */
export const challengeCreateSchema = z.object({
  crew_id: z.guid(),
  type: z.enum(['race', 'king_of_the_hill']),
  invitees: z.array(z.guid()).min(1).max(11),
  start_date: z.iso.date(),
  days: z.int().min(1).max(14),
  scoring: ScoringConfigSchema,
});
export type ChallengeCreate = z.infer<typeof challengeCreateSchema>;

export const challengeRespondSchema = z.object({
  challenge_id: z.guid(),
  accept: z.boolean(),
});
