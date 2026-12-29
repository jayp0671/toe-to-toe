import type { ModifierId } from './scoring.ts';

/** Names and one-line explanations (docs/PLAN.md §5.4), for the badge, sheet and push. */
export const MODIFIER_INFO: Record<ModifierId, { name: string; effect: string }> = {
  double_steps: {
    name: 'Double Steps',
    effect: 'step points count 2×. Bonuses and penalties stay.',
  },
  jackpot_10k: { name: '10K Jackpot', effect: 'the 10K bonus is +10.00.' },
  pure_steps: { name: 'Pure Steps', effect: 'steps only. No bonuses, no penalties.' },
  no_excuses: { name: 'No Excuses', effect: 'penalties are doubled.' },
  final_push: { name: 'Final Push', effect: 'steps from 8 PM count 1.5×.' },
  early_bird: { name: 'Early Bird', effect: 'steps before 9 AM count 1.5×.' },
  stairs_day: { name: 'Stairs Day', effect: 'flight points count 2×, up to 20.00.' },
};
