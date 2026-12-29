import { z } from 'zod';
import { MODIFIERS } from '../scoring.ts';
import { ScoringConfigSchema } from './scoring.ts';
import { zoneSchema } from './profile.ts';

/** A season's modifier settings (docs/PLAN.md §5.4). */
export const ModifierConfigSchema = z.object({
  enabled: z.boolean().default(true),
  frequency: z.enum(['low', 'medium', 'high']).default('medium'),
  types: z.array(z.enum(MODIFIERS)).default([...MODIFIERS]),
  playoffs: z.boolean().default(false),
});
export type ModifierConfig = z.infer<typeof ModifierConfigSchema>;

export const DEFAULT_MODIFIER_CONFIG: ModifierConfig = Object.freeze(
  ModifierConfigSchema.parse({}),
);

export const seasonSignupSchema = z.object({ season_id: z.uuid(), home_tz: zoneSchema });
export const seasonLeaveSchema = z.object({ season_id: z.uuid() });
export const seasonSettingsSchema = z.object({
  season_id: z.uuid(),
  scoring: ScoringConfigSchema,
  modifiers: ModifierConfigSchema,
  crew_game_on: z.boolean(),
});
export const removePlayerSchema = z.object({
  season_id: z.uuid(),
  user_id: z.uuid(),
  confirm: z.literal('REMOVE'),
});
export const cancelSeasonSchema = z.object({ season_id: z.uuid(), confirm: z.literal('CANCEL') });
export const shortSeasonSchema = z.object({ crew_id: z.guid(), start_date: z.iso.date() });
