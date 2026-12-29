/** One season's stored data, shaped for the engine. */
import {
  toResultsInput,
  type SeasonResultsInput,
  type TickData,
} from '../../../packages/engine/src/index.ts';
import type { Db } from './db.ts';

export async function loadSeason(db: Db, seasonId: string): Promise<SeasonResultsInput> {
  const { data, error } = await db.rpc('season_tick_data', { p_season_id: seasonId });
  if (error) throw new Error(error.message);
  return toResultsInput(data as unknown as TickData, seasonId);
}
