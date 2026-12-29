import { z } from 'zod';
import { ScoringConfigSchema } from './scoring.ts';

export const CHALLENGE_TYPES = [
  'race',
  'king_of_the_hill',
  'first_to_x',
  'personal_best',
  'team_battle',
  'survival',
] as const;

/** Settings only some types use. Point targets are integer hundredths. */
export const ChallengeRulesSchema = z.object({
  target: z
    .discriminatedUnion('unit', [
      z.object({ unit: z.literal('steps'), value: z.int().min(1_000).max(500_000) }),
      z.object({ unit: z.literal('points'), value: z.int().min(100).max(1_000_000) }),
    ])
    .optional(),
  minimumSteps: z.int().min(1_000).max(30_000).optional(),
  lives: z.int().min(1).max(5).optional(),
});
export type ChallengeRules = z.infer<typeof ChallengeRulesSchema>;

/** POST /api/challenge/* (docs/PLAN.md §7.2). */
export const challengeCreateSchema = z.object({
  crew_id: z.guid(),
  type: z.enum(CHALLENGE_TYPES),
  rules: ChallengeRulesSchema.default({}),
  /** Team Battle: who is on the second team. Everyone else, the creator included, is on the first. */
  team_two: z.array(z.guid()).max(11).default([]),
  invitees: z.array(z.guid()).min(1).max(11),
  start_date: z.iso.date(),
  days: z.int().min(1).max(14),
  scoring: ScoringConfigSchema,
});
export type ChallengeCreate = z.input<typeof challengeCreateSchema>;

export const challengeRespondSchema = z.object({
  challenge_id: z.guid(),
  accept: z.boolean(),
});
