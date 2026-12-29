import { journeyProgress, ROUTES } from '@t2t/engine';
import { useQuery } from '@tanstack/react-query';
import { loadCrews, type Crew } from '../crew/crew-data.ts';
import type { Client } from '../lib/supabase.ts';
import type { JourneyState } from './model.ts';

export interface JourneyData {
  crew: Crew | null;
  /** The route under way, or the last finished one. */
  journey: JourneyState | null;
}

async function load(client: Client, userId: string): Promise<JourneyData> {
  const crew = (await loadCrews(client, userId))[0] ?? null;
  if (!crew) return { crew, journey: null };
  const rows = await client
    .from('journeys')
    .select('id, route_id, completed_on, journey_milestones(mile, city, passed_at)')
    .eq('crew_id', crew.id)
    .order('created_at', { ascending: false })
    .limit(1);
  if (rows.error) throw new Error(rows.error.message);
  const row = rows.data[0];
  const route = ROUTES.find((r) => r.id === row?.route_id);
  if (!row || !route) return { crew, journey: null };
  const total = await client.rpc('journey_meters', { p_journey_id: row.id });
  if (total.error) throw new Error(total.error.message);
  const meters = Number(total.data);
  return {
    crew,
    journey: {
      route,
      meters,
      complete: row.completed_on !== null || journeyProgress(route, meters).complete,
      milestones: row.journey_milestones
        .map((m) => ({ mile: m.mile, city: m.city, passedAt: m.passed_at }))
        .sort((a, b) => b.mile - a.mile),
    },
  };
}

export const useJourney = (client: Client, userId: string) =>
  useQuery({ queryKey: ['journey', userId], queryFn: () => load(client, userId) });

export const useJourneyTotals = (
  client: Client,
  crewId: string,
  range: { from: string; to: string },
) =>
  useQuery({
    queryKey: ['journey-totals', crewId, range.from, range.to],
    queryFn: async () => {
      const { data, error } = await client.rpc('journey_totals', {
        p_crew_id: crewId,
        p_from: range.from,
        p_to: range.to,
      });
      if (error) throw new Error(error.message);
      return data.map((r) => ({ userId: r.user_id, meters: Number(r.distance_m) }));
    },
  });
