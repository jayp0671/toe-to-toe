import { z } from 'zod';

/** The fixed reaction set (docs/PLAN.md §7.4). */
export const REACTION_EMOJI = ['🔥', '😤', '👀', '💀', '👏', '🐢'] as const;
export const COMMENT_MAX = 140;

const line = z.string().trim().min(1).max(COMMENT_MAX);

export const reactSchema = z.union([
  z.strictObject({ game_id: z.uuid(), emoji: z.enum(REACTION_EMOJI) }),
  z.strictObject({ game_id: z.uuid(), text: line }),
]);
export const nudgeSchema = z.object({ to: z.uuid() });
export const reviewVoteSchema = z.object({ day_id: z.uuid(), vote: z.enum(['void', 'stand']) });
export const dayNoteSchema = z.object({ day_id: z.uuid(), text: line });
