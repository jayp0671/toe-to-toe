/**
 * Season simulator (docs/PLAN.md Appendix A3 layer 7). Plays one month against the LOCAL stack on
 * the fake clock, 15 minutes at a time, using the same /sync, /api and jobs calls as production.
 *
 *   pnpm sim --players 9 --month 2027-01 --zones ET,PT --seed 42 [--chaos] [--keep]
 *
 * Needs `supabase start`. It turns test mode on while it runs and off again at the end.
 */
import { execSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import {
  checkInvariants,
  checkModifierExposure,
  dayWindow,
  formatPoints,
  localDateOf,
  METERS_PER_MILE,
  ROUTES,
  scoreTotals,
  seasonShape,
  toInstant,
  toResultsInput,
  type StoredSeason,
  type TickData,
} from '../packages/engine/src/index.ts';
import { seededRandom } from '../packages/engine/src/random.ts';

const { values: args } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== '--'),
  options: {
    players: { type: 'string', default: '9' },
    month: { type: 'string', default: '2027-01' },
    zones: { type: 'string', default: 'ET,PT' },
    seed: { type: 'string', default: '42' },
    chaos: { type: 'boolean', default: false },
    keep: { type: 'boolean', default: false },
  },
});

const ZONES: Record<string, string> = {
  ET: 'America/New_York',
  AT: 'America/Halifax',
  PT: 'America/Vancouver',
};
const PLAYERS = Number(args.players);
const zones = args.zones.split(',').map((z) => {
  const zone = ZONES[z];
  if (!zone) throw new Error(`Unknown zone ${z}: use ET, AT or PT`);
  return zone;
});
const next = seededRandom(`sim|${args.seed}`);
const chance = (percent: number) => next() % 100 < percent;

// SIM_API_URL and friends point the run at a hosted test project; otherwise the local stack.
const status: Record<string, string | undefined> = process.env['SIM_API_URL']
  ? {
      API_URL: process.env['SIM_API_URL'],
      SERVICE_ROLE_KEY: process.env['SIM_SERVICE_KEY'],
      ANON_KEY: process.env['SIM_ANON_KEY'],
    }
  : Object.fromEntries(
      [
        ...execSync('pnpm exec supabase status -o env', { stdio: ['ignore', 'pipe', 'ignore'] })
          .toString()
          .matchAll(/^([A-Z_]+)="?(.*?)"?$/gm),
      ].map((m) => [m[1], m[2]]),
    );
const URL_ = status['API_URL'] as string;
const SERVICE = status['SERVICE_ROLE_KEY'] as string;
const ANON = status['ANON_KEY'] as string;

async function http<T>(path: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  const { token = SERVICE, headers, ...rest } = init;
  const res = await fetch(`${URL_}${path}`, {
    method: 'POST',
    ...rest,
    headers: {
      apikey: token === SERVICE ? SERVICE : ANON,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...headers,
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${path}: ${res.status} ${text}`);
  return (text ? JSON.parse(text) : null) as T;
}
const get = <T>(path: string, token?: string) =>
  http<T>(path, { method: 'GET', ...(token ? { token } : {}) });
const post = <T>(path: string, body: unknown, token?: string) =>
  http<T>(path, { body: JSON.stringify(body), ...(token ? { token } : {}) });
const setClock = (iso: string | null) =>
  http('/rest/v1/app_config?id=is.true', {
    method: 'PATCH',
    body: JSON.stringify({ test_mode: iso !== null, fake_now: iso }),
  });
const job = (name: string) =>
  http(`/functions/v1/${name}`, {
    body: '{}',
    headers: { CRON_SECRET: process.env['SIM_CRON_SECRET'] ?? 'local-dev-cron-secret' },
  });

interface GameRow {
  phase: string;
  date: string;
  player_a: string;
  player_b: string;
  id: string;
  status: string;
  score_a: number | null;
  score_b: number | null;
  winner: string | null;
  is_forfeit: boolean;
}
interface CrewRow {
  date: string;
  user_id: string;
  score: number;
  beaten: number;
  beaten_by: number;
  result: 'W' | 'L' | 'T';
}
interface PlayerRow {
  user_id: string;
  rank: number;
  h2h_w: number;
  h2h_l: number;
  h2h_t: number;
  crew_w: number;
  crew_l: number;
  crew_t: number;
  win_pct_thousandths: number;
  points_for: number;
  points_against: number;
  steps: number;
}

interface Player {
  id: string;
  name: string;
  tz: string;
  watch: boolean;
  /** Typical daily steps. */
  base: number;
  key: string;
  token: string;
  email: string;
  password: string;
}

async function signIn(email: string, password: string): Promise<string> {
  const session = await post<{ access_token: string }>(
    '/auth/v1/token?grant_type=password',
    { email, password },
    ANON,
  );
  return session.access_token;
}

async function createPlayer(i: number, run: string): Promise<Player> {
  const email = `sim-${run}-${i}@toe-to-toe.test`;
  const password = randomUUID();
  const name = `Sim ${i + 1}`;
  const tz = zones[i % zones.length] as string;
  const { id } = await post<{ id: string }>('/auth/v1/admin/users', {
    email,
    password,
    email_confirm: true,
  });
  await post('/rest/v1/users', {
    id,
    email,
    display_name: name,
    username: `sim_${run}_${i}`,
    default_tz: tz,
  });
  const key = `sim-key-${randomUUID()}`;
  await post('/rest/v1/sync_keys', {
    user_id: id,
    key_hash: createHash('sha256').update(key).digest('hex'),
  });
  const token = await signIn(email, password);
  const base = 3000 + (next() % 11000);
  return { id, name, tz, watch: i % 2 === 0, base, key, token, email, password };
}

// ---------------------------------------------------------------- synthetic steps
/** Share of a day's steps in each local hour: quiet nights, commute, lunch and evening peaks. */
const SHAPE = [0, 0, 0, 0, 0, 1, 3, 7, 9, 5, 4, 5, 9, 6, 4, 5, 7, 10, 9, 7, 5, 3, 2, 1];
const SHAPE_TOTAL = SHAPE.reduce((a, b) => a + b);

interface Sample {
  s: string;
  e: string;
  n: number;
  src: string;
}
/** One player-day: a sample per source and hour, with the hour's true count. */
interface Hour {
  end: number;
  steps: number;
  samples: Sample[];
}

const generated = new Map<string, Hour[]>();
function dayOf(player: Player, date: string): Hour[] {
  const id = `${player.id}|${date}`;
  let hours = generated.get(id);
  if (!hours) {
    // Some lazy and some very long days, so bonuses, penalties and ties of form all happen.
    const factor = chance(8) ? 25 : chance(5) ? 220 : 60 + (next() % 90);
    // Chaos: one day far over 40,000 steps, which the crew votes to void.
    const cheat = args.chaos && player.name === 'Sim 4' && date === `${args.month}-06`;
    const total = cheat ? 60_000 : Math.floor((player.base * factor) / 100);
    const { start } = dayWindow(date, player.tz);
    hours = SHAPE.flatMap((weight, h) => {
      const n = Math.floor((total * weight) / SHAPE_TOTAL);
      if (n === 0) return [];
      const from = start.plus({ hours: h, minutes: 5 });
      const to = from.plus({ minutes: 40 });
      const sample = (src: string, count: number): Sample => ({
        s: from.toISO(),
        e: to.toISO(),
        n: count,
        src,
      });
      // The phone misses some of what the Watch sees; the larger one counts once.
      const samples = player.watch
        ? [
            sample(`${player.name}'s Apple Watch`, n),
            sample(`${player.name}'s iPhone`, Math.floor(n * 0.85)),
          ]
        : [sample(`${player.name}'s iPhone`, n)];
      return [{ end: +to, steps: n, samples }];
    });
    generated.set(id, hours);
  }
  return hours;
}

/** What the server should hold: hour counts sent in an accepted sync before the lock. */
const delivered = new Map<string, Map<number, number>>();

async function sync(player: Player, now: string): Promise<void> {
  const instant = toInstant(now);
  const today = localDateOf(instant, player.tz);
  const yesterday = localDateOf(instant.minus({ days: 1 }), player.tz);
  const steps: Sample[] = [];
  for (const date of [yesterday, today]) {
    const open = instant < dayWindow(date, player.tz).end.plus({ hours: 12 });
    const seen = delivered.get(`${player.id}|${date}`) ?? new Map<number, number>();
    for (const hour of dayOf(player, date)) {
      if (hour.end > +instant) continue;
      steps.push(...hour.samples);
      if (open) seen.set(hour.end, hour.steps);
    }
    delivered.set(`${player.id}|${date}`, seen);
  }
  // About 0.75 m a step, for the Journey.
  const distance_m = steps.map((x) => ({ ...x, n: Math.floor((x.n * 3) / 4) }));
  await post(
    '/functions/v1/sync',
    {
      v: 1,
      kind: 'samples',
      sent_at: now,
      device_tz: player.tz,
      shortcut_version: '1.0',
      metrics: { steps, distance_m },
    },
    player.key,
  );
}

/** Syncs at 12:30 and 9:30 PM, and at 9:00 AM for the previous day. */
function wantsSync(player: Player, now: string): boolean {
  const local = toInstant(now).setZone(player.tz);
  const time = local.hour * 100 + local.minute;
  if (time !== 900 && time !== 1230 && time !== 2130) return false;
  // Chaos: phones that miss a sync, and one player offline for two whole days.
  if (args.chaos) {
    if (chance(15)) return false;
    const offline = `${args.month}-1${player.id < '8' ? '2' : '4'}`;
    const day = localDateOf(toInstant(now), player.tz);
    if (player.name === 'Sim 2' && day >= offline && day < `${args.month}-17`) return false;
  }
  return true;
}

function* ticks(from: string, to: string): Generator<string> {
  for (let t = Date.parse(from); t <= Date.parse(to); t += 15 * 60_000) {
    yield new Date(t).toISOString();
  }
}

let cheatFlag: string | null = null;
/** Once the inflated day is under review, everyone else votes to void it. */
async function voteOnCheat(seasonId: string, players: Player[], now: string): Promise<void> {
  if (cheatFlag || !now.endsWith(':00:00.000Z')) return;
  const cheater = players[3] as Player;
  const [flag] = await get<{ id: string }[]>(
    `/rest/v1/day_flags?season_id=eq.${seasonId}&user_id=eq.${cheater.id}` +
      `&date=eq.${args.month}-06&outcome=is.null&select=id`,
  );
  if (!flag) return;
  cheatFlag = flag.id;
  for (const p of players.filter((x) => x !== cheater && x !== players[2])) {
    await post('/functions/v1/api/review/vote', { day_id: flag.id, vote: 'void' }, p.token);
  }
}

async function startChallenge(
  crewId: string,
  players: Player[],
  type: 'race' | 'king_of_the_hill',
  startDate: string,
  days: number,
): Promise<void> {
  const [host, ...others] = players as [Player, ...Player[]];
  const { challenge_id } = await post<{ challenge_id: string }>(
    '/functions/v1/api/challenge/create',
    {
      crew_id: crewId,
      type,
      invitees: others.map((p) => p.id),
      start_date: startDate,
      days,
      scoring: {},
    },
    host.token,
  );
  for (const p of others) {
    await post('/functions/v1/api/challenge/respond', { challenge_id, accept: true }, p.token);
  }
}

interface ChallengeRow {
  type: string;
  status: string;
  start_date: string;
  end_date: string;
  winner: string | null;
  challenge_entries: { user_id: string; left_on: string | null }[];
}

/* eslint-disable @typescript-eslint/no-non-null-assertion -- the sort keys are fixed */
/** Recomputes each winner from the stored days, apart from the engine's challenge code. */
async function checkChallenges(crewId: string, players: Player[]): Promise<string[]> {
  const all = await get<ChallengeRow[]>(
    `/rest/v1/challenges?crew_id=eq.${crewId}&type=neq.consolation&select=*,challenge_entries(*)`,
  );
  const problems = all.length === 2 ? [] : [`expected 2 challenges, found ${all.length}`];
  for (const c of all) {
    const days = await get<
      { user_id: string; local_date: string; steps: number; status: string }[]
    >(
      `/rest/v1/daily_stats?user_id=in.(${players.map((p) => p.id).join()})` +
        `&local_date=gte.${c.start_date}&local_date=lte.${c.end_date}` +
        '&select=user_id,local_date,steps,status',
    );
    const dates = [...new Set(days.map((d) => d.local_date))].sort();
    const score = (id: string, date: string) => {
      const day = days.find((d) => d.user_id === id && d.local_date === date);
      if (day?.status === 'voided') return { points: 0, steps: 0 };
      const result = scoreTotals(day?.steps ?? 0, 0);
      return { points: result.totalHundredths, steps: result.steps };
    };
    const totals = c.challenge_entries
      .filter((e) => !e.left_on || e.left_on > c.end_date)
      .map((e) => {
        let crowns = 0;
        if (c.type === 'king_of_the_hill') {
          for (const date of dates) {
            const rivals = c.challenge_entries
              .filter((o) => !o.left_on || date < o.left_on)
              .map((o) => score(o.user_id, date));
            const mine = score(e.user_id, date);
            const beaten = rivals.some(
              (r) => r.points > mine.points || (r.points === mine.points && r.steps > mine.steps),
            );
            if (mine.steps > 0 && !beaten) crowns += 1;
          }
        }
        const scores = dates.map((date) => score(e.user_id, date));
        return {
          id: e.user_id,
          key: [
            crowns,
            scores.reduce((sum, d) => sum + d.points, 0),
            scores.reduce((sum, d) => sum + d.steps, 0),
          ],
        };
      })
      .sort((a, b) => b.key[0]! - a.key[0]! || b.key[1]! - a.key[1]! || b.key[2]! - a.key[2]!);
    const winner = totals[0]?.id;
    const name = players.find((p) => p.id === c.winner)?.name ?? '?';
    console.log(`${c.type}: ${c.status}, winner ${name}`);
    if (c.status !== 'completed' || c.winner !== winner) {
      problems.push(`${c.type}: stored winner ${c.winner}, recomputed ${winner} (${c.status})`);
    }
  }
  return problems;
}

/* eslint-enable @typescript-eslint/no-non-null-assertion */
/** The marker moved by the locked distance, and each passed city was announced once. */
async function checkJourney(crewId: string, players: Player[], startedOn: string) {
  const journeys = await get<
    {
      completed_on: string | null;
      journey_days: { distance_m: number }[];
      journey_milestones: { mile: number }[];
    }[]
  >(`/rest/v1/journeys?crew_id=eq.${crewId}&select=*,journey_days(*),journey_milestones(*)`);
  const [journey] = journeys;
  const route = ROUTES[0];
  if (!journey || !route) return ['the Journey never started'];
  const locked = await get<{ user_id: string; distance_m: number }[]>(
    `/rest/v1/daily_stats?user_id=in.(${players.map((p) => p.id).join()})` +
      `&status=eq.locked&local_date=gte.${startedOn}&select=user_id,distance_m&limit=1000`,
  );
  const meters = locked.reduce((sum, d) => sum + d.distance_m, 0);
  const moved = journey.journey_days.reduce((sum, d) => sum + d.distance_m, 0);
  const miles = moved / METERS_PER_MILE;
  const passed = route.waypoints.slice(1).filter((w) => w.mile <= miles);
  const queue = await get<{ user_id: string; dedupe_key: string }[]>(
    `/rest/v1/notification_queue?type=eq.journey&user_id=in.(${players.map((p) => p.id).join()})` +
      '&select=user_id,dedupe_key',
  );
  console.log(`journey: ${miles.toFixed(1)} mi, ${journey.journey_milestones.length} milestones`);
  const problems: string[] = [];
  // Locks after the route finished don't move a finished Journey.
  if (!journey.completed_on && moved !== meters) {
    problems.push(`journey moved ${moved} m, locked days add to ${meters} m`);
  }
  if (journey.journey_milestones.length !== passed.length) {
    problems.push(`expected ${passed.length} milestones, got ${journey.journey_milestones.length}`);
  }
  if (new Set(queue.map((n) => `${n.user_id}${n.dedupe_key}`)).size !== queue.length) {
    problems.push('a milestone push repeated');
  }
  return problems;
}

async function main(): Promise<boolean> {
  const started = performance.now();
  const month = `${args.month}-01`;
  const first = toInstant(`${month}T00:00:00Z`);
  const shape = seasonShape(PLAYERS, first.daysInMonth);
  if (!shape) throw new Error(`No season for ${PLAYERS} players`);
  const run = randomUUID().slice(0, 6);
  const at = (days: number, time: string) =>
    `${first.plus({ days }).toISODate() as string}T${time}:00.000Z`;

  const opening = `${first.minus({ months: 1 }).toISODate().slice(0, 8)}20T15:00:00.000Z`;
  await setClock(opening);
  const players: Player[] = [];
  for (let i = 0; i < PLAYERS; i++) players.push(await createPlayer(i, run));
  const commissioner = players[0] as Player;
  const code = run.toUpperCase().padEnd(8, 'X');
  const crewId = await post<string>('/rest/v1/rpc/crew_create', {
    p_user_id: commissioner.id,
    p_name: `Sim ${run}`,
    p_invite_code: code,
  });
  for (const p of players.slice(1)) {
    await post('/rest/v1/rpc/crew_join', { p_user_id: p.id, p_invite_code: code });
  }

  try {
    await job('jobs-season');
    const [season] = await get<{ id: string }[]>(`/rest/v1/seasons?crew_id=eq.${crewId}&select=id`);
    if (!season) throw new Error('jobs-season did not open a season');
    for (const p of players) {
      await post(
        '/functions/v1/api/season/signup',
        { season_id: season.id, home_tz: p.tz },
        p.token,
      );
    }

    const problems: string[] = [];
    const lastDay = first.daysInMonth - 1;
    let count = 0;
    let signedInAt = performance.now();
    for (const now of ticks(at(-1, '00:00'), at(lastDay + 2, '00:00'))) {
      // Logins last an hour of real time, and a run against a hosted project takes longer.
      if (performance.now() - signedInAt > 30 * 60_000) {
        for (const p of players) p.token = await signIn(p.email, p.password);
        signedInAt = performance.now();
      }
      await setClock(now);
      // Chaos: one player drops out partway through the regular season (§5.8).
      if (args.chaos && now === at(9, '18:00')) {
        const quitter = players[2] as Player;
        await post('/functions/v1/api/season/leave', { season_id: season.id }, quitter.token);
        console.log(`  ${quitter.name} left on ${now.slice(0, 10)}`);
      }
      // A Race and a King of the Hill that run at the same time (§7.2).
      if (now === at(4, '18:00')) {
        for (const [type, days] of [
          ['race', 7],
          ['king_of_the_hill', 5],
        ] as const) {
          await startChallenge(crewId, players, type, first.plus({ days: 6 }).toISODate(), days);
        }
      }
      // The commissioner sets off on the first day (§7.3).
      if (now === at(0, '15:00')) {
        await post(
          '/functions/v1/api/journey/start',
          { crew_id: crewId, route_id: 'nyc-miami' },
          commissioner.token,
        );
      }
      for (const p of players) if (now >= at(0, '00:00') && wantsSync(p, now)) await sync(p, now);
      await job('jobs-season');
      await job('jobs-tick');
      if (args.chaos) await voteOnCheat(season.id, players, now);
      // Once a day, just before the Eastern reveal, look at what a player can see.
      if (now.endsWith('T00:45:00.000Z')) {
        const visible = await get<{ date: string; season_id: string }[]>(
          `/rest/v1/revealed_modifiers?season_id=eq.${season.id}&select=date,season_id`,
          commissioner.token,
        );
        problems.push(
          ...checkModifierExposure(
            visible.map((m) => ({ date: m.date, homeTz: commissioner.tz })),
            toInstant(now),
          ),
        );
      }
      if (++count % 500 === 0) console.log(`  ${now.slice(0, 10)}…`);
    }

    // ---------------------------------------------------------------- compare
    const data = await post<TickData>('/rest/v1/rpc/season_tick_data', { p_season_id: season.id });
    const input = toResultsInput(data, season.id);
    const bySeason = `season_id=eq.${season.id}`;
    const [allGames, crew, table, byes, [state]] = await Promise.all([
      get<GameRow[]>(`/rest/v1/games?${bySeason}&order=date`),
      get<CrewRow[]>(`/rest/v1/crew_games?${bySeason}`),
      get<PlayerRow[]>(`/rest/v1/season_players?${bySeason}&order=rank`),
      get<{ date: string; user_id: string }[]>(`/rest/v1/byes?${bySeason}`),
      get<{ status: string; champion_id: string | null }[]>(
        `/rest/v1/seasons?id=eq.${season.id}&select=status,champion_id`,
      ),
    ]);
    const games = allGames.filter((g) => g.phase === 'regular');
    const stored: StoredSeason = {
      games: games.map((g) => ({
        id: g.id,
        status: g.status,
        scoreA: g.score_a,
        scoreB: g.score_b,
        winner: g.winner,
        isForfeit: g.is_forfeit,
      })),
      crew: crew.map((c) => ({
        date: c.date,
        playerId: c.user_id,
        score: c.score,
        beaten: c.beaten,
        beatenBy: c.beaten_by,
        result: c.result,
      })),
      players: table.map((p) => ({
        playerId: p.user_id,
        rank: p.rank,
        h2h: { w: p.h2h_w, l: p.h2h_l, t: p.h2h_t },
        crew: { w: p.crew_w, l: p.crew_l, t: p.crew_t },
        winPctThousandths: p.win_pct_thousandths,
        pointsFor: p.points_for,
        pointsAgainst: p.points_against,
        steps: p.steps,
      })),
      byes: byes.map((b) => ({ date: b.date, playerId: b.user_id })),
      playoffs: {
        games: allGames
          .filter((g) => g.phase === 'playoff')
          .map((g) => ({
            date: g.date,
            a: g.player_a,
            b: g.player_b,
            status: g.status,
            scoreA: g.score_a,
            scoreB: g.score_b,
            winner: g.winner,
          })),
        champion: state?.champion_id ?? null,
      },
    };
    problems.push(...checkInvariants(input, stored));

    // The nightly job must agree.
    const nightly = (await job('jobs-invariants')) as { problems: number };
    if (nightly.problems > 0) problems.push(`jobs-invariants found ${nightly.problems} problems`);

    if (args.chaos) {
      const flags = await get<{ id: string; outcome: string | null }[]>(
        `/rest/v1/day_flags?season_id=eq.${season.id}&select=id,outcome`,
      );
      const voided = flags.filter((f) => f.outcome === 'voided');
      console.log(`reviews: ${flags.length} flagged, ${voided.length} voided`);
      if (voided.length !== 1 || voided[0]?.id !== cheatFlag) {
        problems.push(`expected the one inflated day to be voided, got ${voided.length}`);
      }
      if (flags.some((f) => f.outcome === null)) problems.push('a review never closed');
      if (input.days.filter((d) => d.voided).length !== 1) problems.push('voided day missing');
    }
    // §5.4: the season's frequency, and never two days running.
    const drawn = Object.keys(data.modifiers).sort();
    if (drawn.length !== 4) problems.push(`expected 4 modifier days, drew ${drawn.length}`);
    if (
      drawn.some(
        (d, i) => i > 0 && Date.parse(d) - Date.parse(drawn[i - 1] as string) <= 86_400_000,
      )
    ) {
      problems.push('modifiers on back-to-back days');
    }

    // The stored days must hold exactly what was sent before each lock.
    for (const day of input.days) {
      const sent = [...(delivered.get(`${day.playerId}|${day.date}`)?.values() ?? [])];
      const expected = sent.reduce((a, b) => a + b, 0);
      if (day.steps !== expected) {
        problems.push(`${day.date} ${day.playerId}: stored ${day.steps}, sent ${expected}`);
      }
    }
    // The regular season must match the §6 cell.
    const scheduled = games.length * 2 + byes.length;
    if (data.dates.length !== shape.regularDays || scheduled !== PLAYERS * shape.regularDays) {
      problems.push(`schedule does not match §6: ${data.dates.length} days`);
    }
    if (games.length !== (PLAYERS * shape.games) / 2 || byes.length !== PLAYERS * shape.byes) {
      problems.push(`expected ${shape.games} games and ${shape.byes} byes each`);
    }
    if (args.chaos) {
      const quitter = (players[2] as Player).id;
      const from = data.players.find((p) => p.id === quitter)?.inactive_from ?? '';
      const after = allGames.filter(
        (g) => g.date >= from && (g.player_a === quitter || g.player_b === quitter),
      );
      if (!from || after.length === 0 || after.some((g) => !g.is_forfeit || g.winner === quitter)) {
        problems.push('the dropout’s remaining games are not all forfeits');
      }
      if (crew.some((c) => c.user_id === quitter && c.date >= from)) {
        problems.push('the dropout is still in the Crew Game');
      }
    }
    // ---------------------------------------------------------------- notifications (§9)
    // PostgREST returns at most 1000 rows a request.
    const queue: { user_id: string; type: string; dedupe_key: string }[] = [];
    for (let offset = 0; offset === queue.length; offset += 1000) {
      queue.push(
        ...(await get<typeof queue>(
          `/rest/v1/notification_queue?user_id=in.(${players.map((p) => p.id).join()})` +
            `&select=user_id,type,dedupe_key&order=id&limit=1000&offset=${offset}`,
        )),
      );
    }
    const activeOn = (id: string, date: string) => {
      const from = data.players.find((p) => p.id === id)?.inactive_from;
      return !from || date < from;
    };
    const sides = allGames.flatMap((g) => [g.player_a, g.player_b].map((id) => ({ id, g })));
    // Every playoff date counts, even after a sweep: the Consolation Race still runs.
    const playoffDays = shape.games && data.playoffs ? data.playoffs.dates : [];
    const playDates = [...data.dates, ...playoffDays];
    const expectedKeys: Record<string, string[]> = {
      matchup: sides
        .filter(({ g }) => activeOn(g.player_a, g.date) && activeOn(g.player_b, g.date))
        .map(({ id, g }) => `${id} matchup:${g.date}`),
      modifier: Object.keys(data.modifiers).flatMap((date) =>
        players.filter((p) => activeOn(p.id, date)).map((p) => `${p.id} modifier:${date}`),
      ),
      sync_final: playDates.flatMap((date) =>
        players.filter((p) => activeOn(p.id, date)).map((p) => `${p.id} sync_final:${date}`),
      ),
      final_result: sides
        .filter(({ id, g }) => g.status === 'final' && activeOn(id, g.date))
        .map(({ id, g }) => `${id} final:${g.id}`),
    };
    const sentKeys = new Set(queue.map((n) => `${n.user_id} ${n.dedupe_key}`));
    for (const [type, keys] of Object.entries(expectedKeys)) {
      // A sweep removes the rest of a playoff series after that morning's matchup alert went out.
      // So does a player who leaves after the 8 AM alert: it went out while they were still in.
      const late = [...playoffDays, ...data.players.flatMap((p) => p.inactive_from ?? [])];
      const extra = (n: { type: string; dedupe_key: string }) =>
        n.type === 'matchup' && late.includes(n.dedupe_key.slice('matchup:'.length));
      const got = queue.filter((n) => n.type === type && !extra(n)).length;
      const wanted = keys.filter((k) => !late.includes(k.split(':')[1] ?? '')).length;
      const need = type === 'matchup' ? wanted : keys.length;
      const missing = keys.filter((k) => !sentKeys.has(k)).length;
      if (missing || got !== need) {
        problems.push(`${type}: expected ${need}, queued ${got}, missing ${missing}`);
      }
    }
    const counts = new Map<string, number>();
    for (const n of queue) counts.set(n.type, (counts.get(n.type) ?? 0) + 1);
    console.log(
      `notifications: ${[...counts]
        .sort()
        .map(([t, n]) => `${t} ${n}`)
        .join(', ')}`,
    );
    problems.push(...(await checkChallenges(crewId, players)));
    problems.push(...(await checkJourney(crewId, players, at(0, '00:00').slice(0, 10))));
    if (state?.status !== 'final') problems.push(`season ended as ${state?.status}, not final`);

    console.log(
      `\n${PLAYERS} players, ${args.month}: ${shape.regularDays} regular days, ` +
        `${shape.games} games and ${shape.byes} byes each, ${Object.keys(data.modifiers).length} ` +
        'modifier days\n',
    );
    console.log(' #  player     H2H      Crew     Win%   PF         PA');
    for (const row of stored.players) {
      const player = players.find((p) => p.id === row.playerId) as Player;
      console.log(
        [
          String(row.rank).padStart(2),
          `${player.name}`.padEnd(9),
          `${row.h2h.w}-${row.h2h.l}-${row.h2h.t}`.padEnd(8),
          `${row.crew.w}-${row.crew.l}-${row.crew.t}`.padEnd(8),
          (row.winPctThousandths / 1000).toFixed(3).padEnd(6),
          formatPoints(row.pointsFor).padEnd(10),
          formatPoints(row.pointsAgainst),
        ].join(' '),
      );
    }
    console.log(
      `\n${count} ticks, ${input.days.length} player-days, ` +
        `${Math.round((performance.now() - started) / 1000)} s`,
    );
    const nameOf = (id: string | null) => players.find((p) => p.id === id)?.name ?? '?';
    for (const g of allGames.filter((x) => x.phase === 'playoff')) {
      console.log(
        `${g.date}  ${nameOf(g.player_a)} ${formatPoints(g.score_a ?? 0)} – ` +
          `${formatPoints(g.score_b ?? 0)} ${nameOf(g.player_b)}`,
      );
    }
    console.log(`champion: ${nameOf(state?.champion_id ?? null)}`);
    if (problems.length === 0) console.log('invariants: all pass (database == engine)');
    else console.log(`invariants: ${problems.length} FAILED\n${problems.slice(0, 30).join('\n')}`);
    return problems.length === 0;
  } finally {
    if (!args.keep) {
      await http(`/rest/v1/crews?id=eq.${crewId}`, { method: 'DELETE' });
      for (const p of players) await http(`/auth/v1/admin/users/${p.id}`, { method: 'DELETE' });
    }
    await setClock(null);
  }
}

process.exit((await main()) ? 0 : 1);
