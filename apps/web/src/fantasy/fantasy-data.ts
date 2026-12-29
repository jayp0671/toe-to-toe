import {
  localDateOf,
  ScoringConfigSchema,
  systemClock,
  type ModifierId,
  type ScoringConfig,
} from '@t2t/engine';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId } from 'react';
import type { Client } from '../lib/supabase.ts';

export interface FantasyPlayer {
  id: string;
  name: string;
  tz: string;
  avatarUrl: string | null;
  color: number;
  former: boolean;
}

export interface Game {
  id: string;
  date: string;
  a: string;
  b: string;
  scoreA: number | null;
  scoreB: number | null;
  status: 'scheduled' | 'live' | 'finalizing' | 'review' | 'final';
  winner: string | null;
  isForfeit: boolean;
  /** Set on playoff games. */
  seriesId?: string | null;
}

export interface BracketSeries {
  id: string;
  round: number;
  a: { seed: number; playerId: string };
  b: { seed: number; playerId: string };
  winsA: number;
  winsB: number;
  winner: string | null;
}

export interface StandingRow {
  playerId: string;
  rank: number | null;
  h2h: string;
  crew: string;
  winPct: number;
  pointsFor: number;
  pointsAgainst: number;
  streak: string;
}

export interface DayData {
  playerId: string;
  date: string;
  steps: number;
  flights: number;
  /** Voided by crew review: scores nothing, with no penalties. */
  voided?: boolean;
  hours: { hourStartUtc: string; steps: number }[];
}

export interface Season {
  id: string;
  month: string;
  status: string;
  bracketSize: number | null;
  config: ScoringConfig;
  crewGameOn: boolean;
  championId?: string | null;
}

export interface FantasyData {
  /** The season being played or just played, if any. */
  season: Season | null;
  /** A season taking sign-ups. */
  signups: {
    id: string;
    month: string;
    startDate: string;
    joined: boolean;
    players: number;
  }[];
  players: FantasyPlayer[];
  games: Game[];
  series?: BracketSeries[];
  byes: { date: string; playerId: string }[];
  standings: StandingRow[];
  /** Days of yesterday, today and any date asked for. */
  days: DayData[];
  modifiers: Record<string, ModifierId>;
  syncedAt: Record<string, string | null>;
}

const EMPTY: FantasyData = {
  season: null,
  signups: [],
  players: [],
  games: [],
  byes: [],
  standings: [],
  days: [],
  modifiers: {},
  syncedAt: {},
};

function ok<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data as NonNullable<T>;
}

async function load(
  client: Client,
  userId: string,
  date?: string,
  seasonId?: string,
): Promise<FantasyData> {
  const mine = ok(
    await client
      .from('crew_members')
      .select('crew_id')
      .eq('user_id', userId)
      .eq('status', 'active'),
  );
  const crewId = mine[0]?.crew_id;
  if (!crewId) return EMPTY;

  const [seasons, members, synced] = await Promise.all([
    client
      .from('seasons')
      .select(
        'id, month, start_date, status, bracket_size, scoring_config, crew_game_on, champion_id',
      )
      .eq('crew_id', crewId)
      .order('month', { ascending: false })
      .limit(seasonId ? 1000 : 3)
      .then(ok),
    client
      .from('crew_members')
      .select('color, users(id, display_name, default_tz, avatar_url)')
      .eq('crew_id', crewId)
      .then(ok),
    client.rpc('crew_last_synced', { p_crew_id: crewId }).then(ok),
  ]);
  const current = seasonId
    ? seasons.find((s) => s.id === seasonId)
    : seasons.find((s) => !['draft', 'signup', 'cancelled'].includes(s.status));
  // A short first season and next month's can be open at once, soonest first.
  const signups: FantasyData['signups'] = [];
  for (const open of seasons.filter((s) => s.status === 'signup').reverse()) {
    const joined = ok(
      await client.from('season_players').select('user_id').eq('season_id', open.id),
    );
    signups.push({
      id: open.id,
      month: open.month,
      startDate: open.start_date,
      joined: joined.some((p) => p.user_id === userId),
      players: joined.length,
    });
  }
  if (!current) return { ...EMPTY, signups };

  const [entries, games, byes, revealed, series] = await Promise.all([
    client.from('season_players').select('*').eq('season_id', current.id).then(ok),
    client.from('games').select('*').eq('season_id', current.id).order('date').then(ok),
    client.from('byes').select('date, user_id').eq('season_id', current.id).then(ok),
    client.from('revealed_modifiers').select('date, type').eq('season_id', current.id).then(ok),
    client.from('playoff_series').select('*').eq('season_id', current.id).then(ok),
  ]);
  const users = new Map(members.map((m) => [m.users.id, m]));
  const players = entries.map((entry) => {
    const member = users.get(entry.user_id);
    return {
      id: entry.user_id,
      name: member?.users.display_name ?? 'Former player',
      tz: entry.home_tz,
      avatarUrl: member?.users.avatar_url ?? null,
      color: member?.color ?? 0,
      former: !member,
    };
  });

  // Hours only for the days on screen: a whole month is more rows than one request returns.
  const myTz = players.find((p) => p.id === userId)?.tz ?? 'America/New_York';
  const now = systemClock.now();
  const today = localDateOf(now, myTz);
  const dates = date ? [date] : [today, localDateOf(now.minus({ days: 1 }), myTz)];
  const ids = players.map((p) => p.id);
  const from = `${[...dates].sort()[0]}T00:00:00Z`;
  const to = `${[...dates].sort().at(-1)}T23:59:59Z`;
  const [stats, hours] = await Promise.all([
    client
      .from('daily_stats')
      .select('user_id, local_date, home_tz, steps, flights, status')
      .in('user_id', ids)
      .in('local_date', dates)
      .then(ok),
    client
      .from('hours')
      .select('user_id, hour_start_utc, steps')
      .in('user_id', ids)
      // A local day can start or end up to 14 hours from the same UTC day.
      .gte('hour_start_utc', new Date(Date.parse(from) - 14 * 3_600_000).toISOString())
      .lte('hour_start_utc', new Date(Date.parse(to) + 14 * 3_600_000).toISOString())
      .then(ok),
  ]);

  return {
    season: {
      id: current.id,
      month: current.month,
      status: current.status,
      bracketSize: current.bracket_size,
      config: ScoringConfigSchema.parse(current.scoring_config),
      crewGameOn: current.crew_game_on,
      championId: current.champion_id,
    },
    signups,
    players,
    games: games.map((g) => ({
      id: g.id,
      date: g.date,
      a: g.player_a,
      b: g.player_b,
      scoreA: g.score_a,
      scoreB: g.score_b,
      status: g.status,
      winner: g.winner,
      isForfeit: g.is_forfeit,
      seriesId: g.series_id,
    })),
    series: series.map((s) => ({
      id: s.id,
      round: s.round,
      a: { seed: s.seed_a, playerId: s.player_a },
      b: { seed: s.seed_b, playerId: s.player_b },
      winsA: s.wins_a,
      winsB: s.wins_b,
      winner: s.winner,
    })),
    byes: byes.map((b) => ({ date: b.date, playerId: b.user_id })),
    standings: entries.map((e) => ({
      playerId: e.user_id,
      rank: e.rank,
      h2h: `${e.h2h_w}-${e.h2h_l}-${e.h2h_t}`,
      crew: `${e.crew_w}-${e.crew_l}-${e.crew_t}`,
      winPct: e.win_pct_thousandths,
      pointsFor: e.points_for,
      pointsAgainst: e.points_against,
      streak: e.streak_result ? `${e.streak_result}${e.streak_length}` : '–',
    })),
    days: stats.map((day) => ({
      playerId: day.user_id,
      date: day.local_date,
      steps: day.status === 'voided' ? 0 : day.steps,
      flights: day.flights,
      voided: day.status === 'voided',
      hours: hours
        .filter(
          (h) =>
            h.user_id === day.user_id &&
            localDateOf(h.hour_start_utc, day.home_tz) === day.local_date,
        )
        .map((h) => ({ hourStartUtc: h.hour_start_utc, steps: h.steps })),
    })),
    modifiers: Object.fromEntries(
      revealed.map((m) => [m.date as string, m.type as ModifierId]),
    ) as Record<string, ModifierId>,
    syncedAt: Object.fromEntries(synced.map((s) => [s.user_id, s.last_sync_at])),
  };
}

/** The Fantasy tab's data, reloaded whenever a crew day or game changes. */
export function useFantasyData(client: Client, userId: string, date?: string, seasonId?: string) {
  const queries = useQueryClient();
  const query = useQuery({
    queryKey: ['fantasy', userId, date ?? '', seasonId ?? ''],
    queryFn: () => load(client, userId, date, seasonId),
  });

  // Unique per caller: a second subscription to the same channel name throws.
  const instance = useId();
  useEffect(() => {
    const refresh = () => void queries.invalidateQueries({ queryKey: ['fantasy', userId] });
    const channel = client
      .channel(`fantasy-${instance}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'games' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'playoff_series' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_stats' }, refresh)
      .subscribe();
    return () => void client.removeChannel(channel);
  }, [client, queries, userId, instance]);

  return query;
}
