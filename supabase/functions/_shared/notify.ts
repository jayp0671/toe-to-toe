/**
 * Queue what is due (the engine decides) and send it (docs/PLAN.md §9). Catch-up and idempotent: the
 * queue's dedupe key makes a second run add nothing, and each row is claimed once before sending.
 */
import {
  planNotifications,
  ScoringConfigSchema,
  type ModifierId,
  type NotifyInput,
  type NotificationType,
} from '../../../packages/engine/src/index.ts';
import type { Db } from './db.ts';

export interface PushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
}

/** Sends one message and returns the push service's HTTP status. */
export type PushSender = (subscription: PushSubscription, payload: PushPayload) => Promise<number>;

function ok<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data as NonNullable<T>;
}

interface NotifyData {
  now: string;
  month: string;
  status: string;
  bracket_size: number | null;
  crew_game_on: boolean;
  scoring_config: unknown;
  players: {
    id: string;
    name: string;
    tz: string;
    inactive_from: string | null;
    rank: number | null;
    h2h_w: number;
    h2h_l: number;
    h2h_t: number;
    crew_w: number;
    crew_l: number;
    crew_t: number;
    last_sync_at: string | null;
  }[];
  games: {
    id: string;
    date: string;
    a: string;
    b: string;
    status: string;
    score_a: number | null;
    score_b: number | null;
    winner: string | null;
    is_forfeit: boolean;
    leader: string | null;
  }[];
  dates: string[];
  playoff_dates: string[];
  modifiers: Record<string, ModifierId>;
  days: (Omit<NotifyInput['days'][number], 'playerId'> & { user_id: string })[];
  flags: { id: string; user_id: string; date: string; steps: number; closes_at: string }[];
  lead_sent: { user_id: string; game_id: string; at: string }[];
}

function toInput(d: NotifyData, seasonId: string): NotifyInput {
  return {
    now: d.now,
    seasonId,
    month: d.month,
    status: d.status,
    bracketSize: d.bracket_size,
    crewGameOn: d.crew_game_on,
    config: ScoringConfigSchema.parse(d.scoring_config),
    players: d.players.map((p) => ({
      id: p.id,
      name: p.name,
      tz: p.tz,
      inactiveFrom: p.inactive_from,
      rank: p.rank,
      h2h: { w: p.h2h_w, l: p.h2h_l, t: p.h2h_t },
      crew: { w: p.crew_w, l: p.crew_l, t: p.crew_t },
      lastSyncAt: p.last_sync_at,
    })),
    games: d.games.map((g) => ({
      id: g.id,
      date: g.date,
      a: g.a,
      b: g.b,
      status: g.status,
      scoreA: g.score_a,
      scoreB: g.score_b,
      winner: g.winner,
      isForfeit: g.is_forfeit,
      leader: g.leader,
    })),
    dates: d.dates,
    playoffDates: d.playoff_dates,
    modifiers: d.modifiers,
    days: d.days.map(({ user_id, ...day }) => ({ ...day, playerId: user_id })),
    flags: d.flags.map((f) => ({
      id: f.id,
      userId: f.user_id,
      date: f.date,
      steps: f.steps,
      closesAt: f.closes_at,
    })),
    leadSent: d.lead_sent.map((s) => ({ userId: s.user_id, gameId: s.game_id, at: s.at })),
  };
}

/** Queues everything due for every season, or for one player's seasons. */
export async function queueNotifications(db: Db, userId?: string): Promise<void> {
  const ids = ok(await db.rpc('notify_season_ids', userId ? { p_user_id: userId } : {}));
  for (const id of ids) {
    const data = ok(await db.rpc('notify_data', { p_season_id: id })) as unknown as NotifyData;
    const flags = ok(
      await db
        .from('day_flags')
        .select('id, user_id, date, steps, closes_at')
        .eq('season_id', id)
        .is('outcome', null),
    );
    const plan = planNotifications(toInput({ ...data, flags }, id));
    if (plan.notifications.length > 0) {
      // Deleted accounts have no user row, so only queue for people who still exist.
      const present = new Set(
        ok(
          await db
            .from('users')
            .select('id')
            .in('id', [...new Set(plan.notifications.map((n) => n.userId))]),
        ).map((u) => u.id),
      );
      ok0(
        await db.from('notification_queue').upsert(
          plan.notifications
            .filter((n) => present.has(n.userId))
            .map((n) => ({
              user_id: n.userId,
              type: n.type,
              dedupe_key: n.dedupeKey,
              title: n.title,
              body: n.body,
              url: n.url,
              due_at_utc: n.dueAt,
              created_at: data.now,
            })),
          { onConflict: 'user_id,dedupe_key', ignoreDuplicates: true },
        ),
      );
    }
    if (plan.leads.length > 0) {
      ok0(
        await db
          .from('game_leads')
          .upsert(plan.leads.map((l) => ({ game_id: l.gameId, leader: l.leader }))),
      );
    }
  }
}

function ok0(result: { error: { message: string } | null }): void {
  if (result.error) throw new Error(result.error.message);
}

/**
 * Sends the due queue rows to each device that has the type on. Without a sender (no VAPID keys) they
 * are marked sent, so keys added later don't release a backlog.
 */
export async function dispatchDue(db: Db, send: PushSender | null): Promise<void> {
  const due = ok(await db.rpc('notification_claim_due'));
  if (due.length === 0 || !send) return;
  const subscriptions = ok(
    await db
      .from('push_subscriptions')
      .select('endpoint, user_id, keys, prefs')
      .in('user_id', [...new Set(due.map((n) => n.user_id))]),
  );
  const gone = new Set<string>();
  await Promise.all(
    due.flatMap((n) =>
      subscriptions
        .filter((s) => s.user_id === n.user_id)
        .filter(
          (s) =>
            (s.prefs as Partial<Record<NotificationType, boolean>>)[n.type as NotificationType] !==
            false,
        )
        .map(async (s) => {
          try {
            const status = await send(
              { endpoint: s.endpoint, keys: s.keys as PushSubscription['keys'] },
              { title: n.title, body: n.body, url: n.url },
            );
            if (status === 404 || status === 410) gone.add(s.endpoint);
          } catch (error) {
            // One broken device must not stop the others.
            console.error('push failed', n.type, error instanceof Error ? error.message : error);
          }
        }),
    ),
  );
  if (gone.size > 0) {
    ok0(
      await db
        .from('push_subscriptions')
        .delete()
        .in('endpoint', [...gone]),
    );
  }
}

/** Both steps, never failing the caller: a push problem must not lose a sync or a job. */
export async function notify(db: Db, send: PushSender | null, userId?: string): Promise<void> {
  try {
    await queueNotifications(db, userId);
    await dispatchDue(db, send);
  } catch (error) {
    console.error('notify failed', error instanceof Error ? error.message : error);
  }
}
