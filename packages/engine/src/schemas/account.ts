import { z } from 'zod';

/** The notification types of docs/PLAN.md §9, each switchable. A missing key means on. */
export const NOTIFICATION_TYPES = [
  'matchup',
  'modifier',
  'lead_change',
  'near_10k',
  'close_game',
  'sync_final',
  'open_to_lock',
  'final_result',
  'review',
  'clinched',
  'nudge',
  'challenge',
  'journey',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const pushPrefsSchema = z.object({
  prefs: z.partialRecord(z.enum(NOTIFICATION_TYPES), z.boolean()),
});

export const deleteAccountSchema = z.object({ confirm: z.literal('DELETE') });
