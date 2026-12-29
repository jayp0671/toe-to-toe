import { describe, expect, it } from 'vitest';
import { planNotifications, type NotifyGame, type NotifyInput } from './notifications.ts';
import { DEFAULT_SCORING_CONFIG } from './schemas/scoring.ts';

const player = (id: string, name: string, tz: string) => ({
  id,
  name,
  tz,
  inactiveFrom: null,
  h2h: { w: 6, l: 2, t: 0 },
  crew: { w: 6, l: 2, t: 0 },
  rank: null,
  lastSyncAt: null as string | null,
});
const et = player('a', 'Ana', 'America/New_York');
const at = player('b', 'Ben', 'America/Halifax');
const pt = player('c', 'Cy', 'America/Los_Angeles');

const game = (over: Partial<NotifyGame> = {}): NotifyGame => ({
  id: 'g1',
  date: '2027-01-10',
  a: 'a',
  b: 'b',
  status: 'live',
  scoreA: null,
  scoreB: null,
  winner: null,
  isForfeit: false,
  leader: null,
  ...over,
});

const input = (now: string, over: Partial<NotifyInput> = {}): NotifyInput => ({
  now,
  seasonId: 's1',
  month: '2027-01-01',
  status: 'live',
  bracketSize: 4,
  crewGameOn: true,
  config: DEFAULT_SCORING_CONFIG,
  players: [et, at, pt],
  games: [game()],
  dates: ['2027-01-10', '2027-01-11'],
  playoffDates: [],
  modifiers: {},
  days: [],
  flags: [],
  leadSent: [],
  ...over,
});

const day = (playerId: string, steps: number, date = '2027-01-10') => ({
  playerId,
  date,
  steps,
  flights: 0,
  voided: false,
  hours: [{ hourStartUtc: `${date}T17:00:00Z`, steps }],
});

const of = (plan: ReturnType<typeof planNotifications>, type: string) =>
  plan.notifications.filter((n) => n.type === type);

describe('timed notifications fire at local time (§9)', () => {
  it('sends the 8 AM matchup per home zone', () => {
    // 8:00 AM in Halifax is 12:00 UTC; New York 13:00; Vancouver 16:00.
    const who = (now: string) => of(planNotifications(input(now)), 'matchup').map((n) => n.userId);
    expect(who('2027-01-10T11:59:00Z')).toEqual([]);
    expect(who('2027-01-10T12:00:00Z')).toEqual(['b']);
    expect(who('2027-01-10T13:00:00Z')).toEqual(['a', 'b']);
    const [ana] = of(planNotifications(input('2027-01-10T13:00:00Z')), 'matchup');
    expect(ana).toMatchObject({
      dedupeKey: 'matchup:2027-01-10',
      dueAt: '2027-01-10T13:00:00.000Z',
      body: 'Game day: you vs Ben. Ben is 6–2 this month. Lace up.',
      url: '/fantasy/games/g1',
    });
  });

  it('announces tomorrow’s modifier at 8 PM local', () => {
    const over = { modifiers: { '2027-01-11': 'early_bird' as const } };
    const who = (now: string) =>
      of(planNotifications(input(now, over)), 'modifier').map((n) => n.userId);
    expect(who('2027-01-10T23:59:00Z')).toEqual([]);
    expect(who('2027-01-11T00:00:00Z')).toEqual(['b']);
    // Midnight has passed in Halifax by then, so it is no longer "the night before".
    expect(who('2027-01-11T04:00:00Z')).toEqual(['a', 'c']);
    expect(of(planNotifications(input('2027-01-11T01:00:00Z', over)), 'modifier')[0]?.body).toBe(
      'Tomorrow is Early Bird: steps before 9 AM count 1.5×.',
    );
  });

  it('warns about a close game at 10 PM, only under 10.00', () => {
    const close = { days: [day('a', 8_000), day('b', 8_640)] };
    const [ana, ben] = of(
      planNotifications(input('2027-01-11T03:00:00Z', close)),
      'close_game',
    ).sort((x, y) => x.userId.localeCompare(y.userId));
    expect(ana?.body).toBe('2 hours left and you’re down 6.40. 641 steps flips it.');
    expect(ben?.body).toBe('2 hours left and you’re up 6.40.');
    const far = { days: [day('a', 8_000), day('b', 9_000)] };
    expect(of(planNotifications(input('2027-01-11T03:00:00Z', far)), 'close_game')).toEqual([]);
  });

  it('asks for a final sync at 11:30 PM on a game day, bye players included', () => {
    const plan = planNotifications(input('2027-01-11T04:30:00Z'));
    expect(of(plan, 'sync_final').map((n) => n.userId)).toEqual(['a']);
    expect(
      of(planNotifications(input('2027-01-11T07:30:00Z')), 'sync_final').map((n) => n.userId),
    ).toEqual(['c']);
  });

  it('nags at 9 AM only those who have not synced since midnight', () => {
    const players = [{ ...et, lastSyncAt: '2027-01-11T05:30:00Z' }, at, pt];
    const plan = planNotifications(input('2027-01-11T14:00:00Z', { players }));
    expect(of(plan, 'open_to_lock').map((n) => n.userId)).toEqual(['b']);
  });

  it('sends no matchup to or against a player who left', () => {
    const players = [{ ...et, inactiveFrom: '2027-01-10' }, at, pt];
    const plan = planNotifications(input('2027-01-10T13:00:00Z', { players }));
    expect(of(plan, 'matchup').map((n) => n.userId)).toEqual([]);
  });
});

describe('sync driven notifications', () => {
  const now = '2027-01-10T18:00:00Z';
  it('fires within 500 steps of 10K, once a day', () => {
    const plan = planNotifications(input(now, { days: [day('a', 9_588), day('b', 10_000)] }));
    expect(of(plan, 'near_10k')).toMatchObject([
      {
        userId: 'a',
        dedupeKey: 'near_10k:2027-01-10',
        body: '412 steps to 10K. One lap around the block.',
      },
    ]);
  });

  it('tells the player who just lost the lead, at most once an hour per game', () => {
    const over = { games: [game({ leader: 'a' })], days: [day('a', 7_910), day('b', 8_432)] };
    const plan = planNotifications(input(now, over));
    expect(of(plan, 'lead_change')).toMatchObject([
      { userId: 'a', body: 'Ben just took the lead, 84.32 to 79.10.' },
    ]);
    expect(plan.leads).toEqual([{ gameId: 'g1', leader: 'b' }]);
    const limited = input(now, {
      ...over,
      leadSent: [{ userId: 'a', gameId: 'g1', at: '2027-01-10T17:01:00Z' }],
    });
    expect(of(planNotifications(limited), 'lead_change')).toEqual([]);
    const later = input(now, {
      ...over,
      leadSent: [{ userId: 'a', gameId: 'g1', at: '2027-01-10T17:00:00Z' }],
    });
    expect(of(planNotifications(later), 'lead_change')).toHaveLength(1);
  });
});

describe('event notifications', () => {
  it('reports a final once per player', () => {
    const final = game({ status: 'final', scoreA: 13_138, scoreB: 11_802, winner: 'a' });
    const plan = planNotifications(input('2027-01-11T19:00:00Z', { games: [final] }));
    expect(of(plan, 'final_result')).toMatchObject([
      {
        userId: 'a',
        dedupeKey: 'final:g1',
        body: 'Final: you beat Ben 131.38 to 118.02. You’re 6–2.',
      },
      { userId: 'b', body: 'Final: you lost to Ana 118.02 to 131.38. You’re 6–2.' },
    ]);
  });

  it('opens a review to everyone in the season', () => {
    const flag = {
      id: 'f1',
      userId: 'b',
      date: '2027-01-12',
      steps: 41_882,
      closesAt: '2027-01-14T17:00:00Z',
    };
    const plan = planNotifications(input('2027-01-13T17:00:00Z', { flags: [flag] }));
    expect(of(plan, 'review').map((n) => n.userId)).toEqual(['a', 'b', 'c']);
    expect(of(plan, 'review')[0]?.body).toBe(
      'Ben’s Tuesday (41,882 steps) is up for review. Vote by noon Thursday.',
    );
  });

  it('says clinched or out only once it is mathematically certain', () => {
    const dates = Array.from({ length: 10 }, (_, i) => `2027-01-${String(i + 1).padStart(2, '0')}`);
    const rec = (p: typeof et, w: number, l: number) => ({
      ...p,
      h2h: { w, l, t: 0 },
      crew: { w, l, t: 0 },
    });
    const players = [rec(et, 9, 0), rec(at, 1, 8), rec(pt, 1, 8)];
    const plan = planNotifications(
      input('2027-01-10T18:00:00Z', { players, dates, bracketSize: 2 }),
    );
    expect(of(plan, 'clinched')).toMatchObject([
      { userId: 'a', body: 'You clinched a playoff spot.' },
    ]);
    const early = planNotifications(input('2027-01-10T18:00:00Z', { dates, bracketSize: 2 }));
    expect(of(early, 'clinched')).toEqual([]);
  });
});
