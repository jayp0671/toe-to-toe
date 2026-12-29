import { useQuery } from '@tanstack/react-query';
import {
  ModifierConfigSchema,
  ScoringConfigSchema,
  shortSeasonWindow,
  systemClock,
  type ModifierConfig,
  type ScoringConfig,
} from '@t2t/engine';
import type { Client } from '../lib/supabase.ts';

export interface ManagedSeason {
  id: string;
  month: string;
  status: string;
  /** Settings can change only before the roster lock. */
  editable: boolean;
  scoring: ScoringConfig;
  modifiers: ModifierConfig;
  crewGameOn: boolean;
  players: { id: string; name: string; inactive: boolean }[];
}

export interface CommissionerData {
  isCommissioner: boolean;
  seasons: ManagedSeason[];
  /** Set while the crew may still start a short first season this month. */
  shortStart: { crewId: string; min: string; max: string } | null;
}

function ok<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message);
  return result.data as NonNullable<T>;
}

async function load(client: Client, userId: string): Promise<CommissionerData> {
  const mine = ok(
    await client
      .from('crew_members')
      .select('crew_id, crews(commissioner_id, crew_tz)')
      .eq('user_id', userId)
      .eq('status', 'active'),
  );
  const crew = mine[0];
  if (!crew || crew.crews.commissioner_id !== userId) {
    return { isCommissioner: false, seasons: [], shortStart: null };
  }
  const [seasons, members] = await Promise.all([
    client
      .from('seasons')
      .select(
        'id, month, status, scoring_config, modifier_config, crew_game_on, rosters_locked_at, champion_id',
      )
      .eq('crew_id', crew.crew_id)
      .not('status', 'in', '(final,cancelled)')
      .order('month')
      .then(ok),
    client
      .from('crew_members')
      .select('users(id, display_name)')
      .eq('crew_id', crew.crew_id)
      .then(ok),
  ]);
  const entries = seasons.length
    ? ok(
        await client
          .from('season_players')
          .select('season_id, user_id, status')
          .in(
            'season_id',
            seasons.map((s) => s.id),
          ),
      )
    : [];
  const names = new Map(members.map((m) => [m.users.id, m.users.display_name]));
  const played = ok(
    await client
      .from('seasons')
      .select('id')
      .eq('crew_id', crew.crew_id)
      .in('status', ['scheduled', 'live', 'rest', 'playoffs', 'final'])
      .limit(1),
  );
  const now = systemClock.now();
  const window = shortSeasonWindow(now.toISO() ?? '', crew.crews.crew_tz);
  const month = now.setZone(crew.crews.crew_tz).toFormat('yyyy-MM-01');
  const started = seasons.some((s) => s.month === month);
  return {
    isCommissioner: true,
    shortStart:
      window && played.length === 0 && !started ? { crewId: crew.crew_id, ...window } : null,
    seasons: seasons.map((s) => ({
      id: s.id,
      month: s.month,
      status: s.status,
      editable: s.status === 'signup' && !s.rosters_locked_at,
      scoring: ScoringConfigSchema.parse(s.scoring_config),
      modifiers: ModifierConfigSchema.parse(s.modifier_config),
      crewGameOn: s.crew_game_on,
      players: entries
        .filter((e) => e.season_id === s.id)
        .map((e) => ({
          id: e.user_id,
          name: names.get(e.user_id) ?? 'Former player',
          inactive: e.status === 'inactive',
        }))
        .sort((x, y) => x.name.localeCompare(y.name)),
    })),
  };
}

export const useCommissionerData = (client: Client, userId: string) =>
  useQuery({ queryKey: ['commissioner', userId], queryFn: () => load(client, userId) });
