/** jobs-tick: recompute every unfinished challenge from stored days (§7.2). */
import {
  ChallengeRulesSchema,
  computeChallenge,
  personalBaseline,
  ScoringConfigSchema,
  type ChallengeType,
} from '../../../packages/engine/src/index.ts';
import type { Db } from './db.ts';

function rows<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data as NonNullable<T>;
}

const daysBefore = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

export async function runChallenges(db: Db): Promise<void> {
  const left = await db.rpc('challenge_mark_left');
  if (left.error) throw new Error(left.error.message);
  const clock = await db.rpc('app_now');
  const now = String(rows(clock));
  const open = rows(
    await db
      .from('challenges')
      .select('id, type, config, rules, start_date, end_date, status, challenge_entries(*)')
      .neq('type', 'consolation')
      .neq('status', 'completed'),
  );
  for (const challenge of open) {
    const accepted = challenge.challenge_entries.filter((e) => e.status === 'accepted');
    const stored = rows(
      await db
        .from('daily_stats')
        .select('user_id, local_date, steps, flights, status')
        .in(
          'user_id',
          accepted.map((e) => e.user_id),
        )
        .gte('local_date', challenge.start_date)
        .lte('local_date', challenge.end_date),
    );
    // Personal Best compares with each player's own 30 days before the start.
    const history =
      challenge.type === 'personal_best'
        ? rows(
            await db
              .from('daily_stats')
              .select('user_id, steps, status')
              .in(
                'user_id',
                accepted.map((e) => e.user_id),
              )
              .gte('local_date', daysBefore(challenge.start_date, 30))
              .lt('local_date', challenge.start_date),
          ).filter((d) => d.status !== 'voided')
        : [];
    const result = computeChallenge({
      type: challenge.type as ChallengeType,
      startDate: challenge.start_date,
      endDate: challenge.end_date,
      config: ScoringConfigSchema.parse(challenge.config),
      rules: ChallengeRulesSchema.parse(challenge.rules),
      entries: accepted.map((e) => ({
        playerId: e.user_id,
        tz: e.home_tz as string,
        leftOn: e.left_on,
        team: e.team,
        baseline: personalBaseline(
          history.filter((d) => d.user_id === e.user_id).map((d) => d.steps),
        ),
      })),
      days: stored.map((d) => ({
        playerId: d.user_id,
        date: d.local_date,
        steps: d.steps,
        flights: d.flights,
        voided: d.status === 'voided',
      })),
      now,
    });
    // It is under way once the start date has begun in the earliest zone.
    const today = accepted
      .map((e) => new Intl.DateTimeFormat('en-CA', { timeZone: e.home_tz as string }))
      .map((format) => format.format(new Date(now)))
      .sort()
      .at(-1);
    const started = today !== undefined && today >= challenge.start_date;
    const status = result.complete ? 'completed' : started ? 'active' : 'upcoming';
    const applied = await db.rpc('challenge_apply', {
      p_challenge_id: challenge.id,
      p_status: status,
      p_entries: result.standings.map((s) => ({ ...s })),
      p_days: result.days.map((d) => ({
        ...d,
        crown: result.crowns.some((c) => c.date === d.date && c.holders.includes(d.playerId)),
      })),
      p_winners: result.winners,
    });
    if (applied.error) throw new Error(applied.error.message);
  }
}
