import { useQuery } from '@tanstack/react-query';
import { loadCrews, type Crew } from '../crew/crew-data.ts';
import type { Client } from '../lib/supabase.ts';
import type { Challenge } from './model.ts';

export interface ChallengesData {
  crew: Crew | null;
  challenges: Challenge[];
}

async function load(client: Client, userId: string): Promise<ChallengesData> {
  const crew = (await loadCrews(client, userId))[0] ?? null;
  if (!crew) return { crew, challenges: [] };
  const { data, error } = await client
    .from('challenges')
    .select('id, type, start_date, end_date, status, winner, challenge_entries(*)')
    .eq('crew_id', crew.id)
    .order('start_date', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return {
    crew,
    challenges: data.map((c) => ({
      id: c.id,
      type: c.type as Challenge['type'],
      startDate: c.start_date,
      endDate: c.end_date,
      status: c.status as Challenge['status'],
      winner: c.winner,
      entries: c.challenge_entries.map((e) => ({
        userId: e.user_id,
        status: e.status as Challenge['entries'][number]['status'],
        points: e.points,
        steps: e.steps,
        crowns: e.crowns,
        rank: e.rank,
        team: e.team,
        lives: e.lives,
      })),
    })),
  };
}

export const useChallenges = (client: Client, userId: string) =>
  useQuery({ queryKey: ['challenges', userId], queryFn: () => load(client, userId) });

export interface ChallengeDay {
  userId: string;
  date: string;
  points: number;
  crown: boolean;
}

export const useChallengeDays = (client: Client, challengeId: string) =>
  useQuery({
    queryKey: ['challenge-days', challengeId],
    queryFn: async (): Promise<ChallengeDay[]> => {
      const { data, error } = await client
        .from('challenge_days')
        .select('user_id, date, points, crown')
        .eq('challenge_id', challengeId)
        .order('date');
      if (error) throw new Error(error.message);
      return data.map((d) => ({
        userId: d.user_id,
        date: d.date,
        points: d.points,
        crown: d.crown,
      }));
    },
  });
