import { DateTime } from 'luxon';
import { formatPoints } from './format.ts';
import { stepsToLead } from './matchup.ts';
import { MODIFIER_INFO } from './modifier-text.ts';
import type { NotificationType } from './schemas/account.ts';
import type { ScoringConfig } from './schemas/scoring.ts';
import { BONUS_STEPS, scoreDay, type HourSteps, type ModifierId } from './scoring.ts';
import type { LocalDate } from './time.ts';

/**
 * Which notifications are due (docs/PLAN.md §9, copy from Appendix B9). Pure: jobs-tick and /sync
 * queue the result, and the queue's dedupe key makes running it again harmless.
 */

export const NEAR_10K = 500;
export const CLOSE_MARGIN = 1_000;
export const LEAD_LIMIT_MINUTES = 60;

export interface Record3Short {
  w: number;
  l: number;
  t: number;
}

export interface NotifyPlayer {
  id: string;
  name: string;
  tz: string;
  inactiveFrom: LocalDate | null;
  h2h: Record3Short;
  crew: Record3Short;
  rank: number | null;
  lastSyncAt: string | null;
}

export interface NotifyGame {
  id: string;
  date: LocalDate;
  a: string;
  b: string;
  status: string;
  scoreA: number | null;
  scoreB: number | null;
  winner: string | null;
  isForfeit: boolean;
  /** Who was ahead the last time we looked. */
  leader: string | null;
}

export interface NotifyDay {
  playerId: string;
  date: LocalDate;
  steps: number;
  flights: number;
  voided: boolean;
  hours: readonly HourSteps[];
}

export interface NotifyInput {
  now: string;
  seasonId: string;
  month: LocalDate;
  status: string;
  bracketSize: number | null;
  crewGameOn: boolean;
  config: ScoringConfig;
  players: readonly NotifyPlayer[];
  games: readonly NotifyGame[];
  /** Regular-season dates. */
  dates: readonly LocalDate[];
  playoffDates: readonly LocalDate[];
  modifiers: Readonly<Record<LocalDate, ModifierId>>;
  /** Days around today. */
  days: readonly NotifyDay[];
  /** Reviews that are open. */
  flags: readonly {
    id: string;
    userId: string;
    date: LocalDate;
    steps: number;
    closesAt: string;
  }[];
  /** Recent opponent alerts. */
  leadSent: readonly { userId: string; gameId: string; at: string }[];
}

export interface PlannedNotification {
  userId: string;
  type: NotificationType;
  dedupeKey: string;
  title: string;
  body: string;
  url: string;
  dueAt: string;
}

export interface NotificationPlan {
  notifications: PlannedNotification[];
  leads: { gameId: string; leader: string }[];
}

const TITLE = 'Toe to Toe';
const iso = (at: DateTime) => at.toUTC().toISO() ?? '';

export function planNotifications(input: NotifyInput): NotificationPlan {
  const notifications: PlannedNotification[] = [];
  const leads: NotificationPlan['leads'] = [];
  const now = DateTime.fromISO(input.now, { zone: 'utc' });
  const playing = input.status !== 'final';
  const names = new Map(input.players.map((p) => [p.id, p.name]));
  const nameOf = (id: string) => names.get(id) ?? 'Former player';
  const activeOn = (p: NotifyPlayer, date: LocalDate) =>
    p.inactiveFrom === null || date < p.inactiveFrom;
  const gameOf = (id: string, date: LocalDate) =>
    input.games.find((g) => g.date === date && (g.a === id || g.b === id));
  const gameDates = new Set([...input.dates, ...input.playoffDates]);

  const add = (
    userId: string,
    type: NotificationType,
    dedupeKey: string,
    body: string,
    url: string,
    dueAt: DateTime = now,
  ) =>
    notifications.push({
      userId,
      type,
      dedupeKey,
      title: TITLE,
      body,
      url,
      dueAt: iso(dueAt),
    });

  const scoreOf = (playerId: string, tz: string, date: LocalDate) => {
    const day = input.days.find((d) => d.playerId === playerId && d.date === date);
    const scoring = {
      homeTz: tz,
      hours: day?.hours ?? [],
      flights: day?.flights ?? 0,
      config: input.config,
      modifier: input.modifiers[date] ?? null,
    };
    return {
      steps: day?.steps ?? 0,
      points: day?.voided ? 0 : scoreDay(scoring).totalHundredths,
      scoring,
    };
  };

  for (const me of input.players) {
    const local = now.setZone(me.tz);
    const today = local.toISODate() as LocalDate;
    const tomorrow = local.plus({ days: 1 }).toISODate() as LocalDate;
    const yesterday = local.minus({ days: 1 }).toISODate() as LocalDate;
    const at = (hour: number, minute = 0) => local.set({ hour, minute, second: 0, millisecond: 0 });
    /** Due from `hour:minute` until `until` o'clock the same day. */
    const window = (hour: number, minute: number, until: number) =>
      local >= at(hour, minute) && local.hour < until;

    if (playing && activeOn(me, today)) {
      const game = gameOf(me.id, today);
      const gameUrl = game ? `/fantasy/games/${game.id}` : '/fantasy';
      const them = game && input.players.find((p) => p.id === (game.a === me.id ? game.b : game.a));

      // Open until the evening: a playoff pairing can be decided after 8 AM.
      if (them && activeOn(them, today) && window(8, 0, 20)) {
        add(
          me.id,
          'matchup',
          `matchup:${today}`,
          `Game day: you vs ${them.name}. ${them.name} is ${them.h2h.w}–${them.h2h.l} this month. Lace up.`,
          gameUrl,
          at(8),
        );
      }

      if (gameDates.has(today)) {
        const mine = scoreOf(me.id, me.tz, today);
        if (mine.steps >= BONUS_STEPS - NEAR_10K && mine.steps < BONUS_STEPS) {
          add(
            me.id,
            'near_10k',
            `near_10k:${today}`,
            `${(BONUS_STEPS - mine.steps).toLocaleString('en-US')} steps to 10K. One lap around the block.`,
            '/',
          );
        }
        if (window(23, 30, 24)) {
          add(
            me.id,
            'sync_final',
            `sync_final:${today}`,
            'Day’s almost done. Open one of your sync apps to lock in today’s steps.',
            '/',
            at(23, 30),
          );
        }
      }

      if (game && them && game.status !== 'final' && activeOn(them, today) && window(22, 0, 24)) {
        const mine = scoreOf(me.id, me.tz, today);
        const theirs = scoreOf(them.id, them.tz, today).points;
        const margin = mine.points - theirs;
        if (Math.abs(margin) < CLOSE_MARGIN) {
          const need = margin < 0 ? stepsToLead(mine.scoring, theirs, input.now) : null;
          const body =
            margin < 0
              ? `2 hours left and you’re down ${formatPoints(-margin)}.` +
                (need === null ? '' : ` ${need.toLocaleString('en-US')} steps flips it.`)
              : margin > 0
                ? `2 hours left and you’re up ${formatPoints(margin)}.`
                : '2 hours left and it’s level.';
          add(me.id, 'close_game', `close_game:${today}`, body, gameUrl, at(22));
        }
      }
    }

    if (playing && activeOn(me, tomorrow)) {
      const modifier = input.modifiers[tomorrow];
      if (modifier && window(20, 0, 24)) {
        const { name, effect } = MODIFIER_INFO[modifier];
        add(
          me.id,
          'modifier',
          `modifier:${tomorrow}`,
          `Tomorrow is ${name}: ${effect}`,
          '/fantasy',
          at(20),
        );
      }
    }

    if (
      playing &&
      gameDates.has(yesterday) &&
      activeOn(me, yesterday) &&
      window(9, 0, 12) &&
      (me.lastSyncAt === null || DateTime.fromISO(me.lastSyncAt) < at(0))
    ) {
      add(
        me.id,
        'open_to_lock',
        `open_to_lock:${yesterday}`,
        'Yesterday isn’t in yet. Open one of your sync apps before noon.',
        '/',
        at(9),
      );
    }

    const oldest = local.minus({ days: 2 }).toISODate() as LocalDate;
    for (const game of input.games) {
      if (game.status !== 'final' || game.date < oldest) continue;
      if ((game.a !== me.id && game.b !== me.id) || !activeOn(me, game.date)) continue;
      const asA = game.a === me.id;
      const them = nameOf(asA ? game.b : game.a);
      const mine = asA ? game.scoreA : game.scoreB;
      const theirs = asA ? game.scoreB : game.scoreA;
      const verb = game.winner === null ? 'tied' : game.winner === me.id ? 'beat' : 'lost to';
      const score = game.isForfeit
        ? ' by forfeit'
        : ` ${formatPoints(mine ?? 0)} to ${formatPoints(theirs ?? 0)}`;
      add(
        me.id,
        'final_result',
        `final:${game.id}`,
        `Final: you ${verb} ${them}${score}. You’re ${me.h2h.w}–${me.h2h.l}.`,
        `/fantasy/games/${game.id}`,
      );
    }

    for (const flag of input.flags) {
      if (!activeOn(me, flag.date)) continue;
      const weekday = DateTime.fromISO(flag.date).toFormat('cccc', { locale: 'en-US' });
      const closes = DateTime.fromISO(flag.closesAt).setZone(me.tz);
      const time =
        closes.hour === 12 && closes.minute === 0
          ? 'noon'
          : closes.toFormat(closes.minute ? 'h:mm a' : 'h a', { locale: 'en-US' });
      const whose = flag.userId === me.id ? 'Your' : `${nameOf(flag.userId)}’s`;
      const ask = flag.userId === me.id ? 'Add a note' : 'Vote';
      add(
        me.id,
        'review',
        `review:${flag.id}`,
        `${whose} ${weekday} (${flag.steps.toLocaleString('en-US')} steps) is up for review. ${ask} by ${time} ${closes.toFormat('cccc', { locale: 'en-US' })}.`,
        '/fantasy?tab=Reviews',
      );
    }

    if (playing && activeOn(me, today)) {
      const verdict = clinch(input, me);
      if (verdict) {
        const start = input.playoffDates[0];
        const body =
          verdict === 'in'
            ? 'You clinched a playoff spot.'
            : 'Playoffs are out of reach.' +
              (start
                ? ` The Consolation Race starts ${DateTime.fromISO(start).toFormat('LLL d', { locale: 'en-US' })}.`
                : '');
        add(me.id, 'clinched', `clinch:${input.seasonId}`, body, '/fantasy?tab=Standings');
      }
    }
  }

  if (playing) {
    for (const game of input.games) {
      if (game.status !== 'live' && game.status !== 'finalizing') continue;
      const sides = [game.a, game.b].map((id) => input.players.find((p) => p.id === id));
      const [a, b] = sides;
      if (!a || !b || !activeOn(a, game.date) || !activeOn(b, game.date)) continue;
      const scoreA = scoreOf(a.id, a.tz, game.date).points;
      const scoreB = scoreOf(b.id, b.tz, game.date).points;
      if (scoreA === scoreB) continue;
      const [leader, trailer, high, low] =
        scoreA > scoreB ? [a, b, scoreA, scoreB] : [b, a, scoreB, scoreA];
      if (game.leader === leader.id) continue;
      leads.push({ gameId: game.id, leader: leader.id });
      // The first lead of a game is nobody "taking" it.
      if (game.leader !== trailer.id) continue;
      const recent = input.leadSent.some(
        (s) =>
          s.userId === trailer.id &&
          s.gameId === game.id &&
          now.diff(DateTime.fromISO(s.at), 'minutes').minutes < LEAD_LIMIT_MINUTES,
      );
      if (recent) continue;
      add(
        trailer.id,
        'lead_change',
        `lead:${game.id}:${iso(now)}`,
        `${leader.name} just took the lead, ${formatPoints(high)} to ${formatPoints(low)}.`,
        `/fantasy/games/${game.id}`,
      );
    }
  }
  return { notifications, leads };
}

/** Whether a playoff spot is already certain either way. Ties at the line stay undecided. */
function clinch(input: NotifyInput, me: NotifyPlayer): 'in' | 'out' | null {
  const spots = input.bracketSize;
  if (!spots) return null;
  if (input.status === 'rest' || input.status === 'playoffs') {
    return me.rank === null ? null : me.rank <= spots ? 'in' : 'out';
  }
  if (input.status !== 'live') return null;
  const total = input.dates.length;
  /** Win points (a tie is half) now and at best, out of 2 × games. */
  const bounds = (p: NotifyPlayer) => {
    const now = 2 * (p.h2h.w + p.crew.w) + p.h2h.t + p.crew.t;
    const played = p.h2h.w + p.h2h.l + p.h2h.t + p.crew.w + p.crew.l + p.crew.t;
    // At most one head-to-head game and one Crew Game per date left.
    const games = total * (input.crewGameOn ? 2 : 1);
    return { min: now, max: now + 2 * Math.max(0, games - played), games };
  };
  const mine = bounds(me);
  const others = input.players.filter((p) => p.id !== me.id && p.inactiveFrom === null).map(bounds);
  if (others.filter((o) => o.max >= mine.min).length < spots) return 'in';
  if (others.filter((o) => o.min > mine.max).length >= spots) return 'out';
  return null;
}
