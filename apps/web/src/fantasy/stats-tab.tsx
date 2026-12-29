import { formatPoints, toInstant } from '@t2t/engine';
import { useQuery } from '@tanstack/react-query';
import { DateTime } from 'luxon';
import { lazy, Suspense } from 'react';
import { Card } from '../components/card.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { Skeleton } from '../components/skeleton.tsx';
import type { Client } from '../lib/supabase.ts';
import { shortDate } from '../challenges/model.ts';
import type { FantasyData } from './fantasy-data.ts';
import { liveScore, playerOf } from './model.ts';
import { hourLabel, peakHour, seasonHighs, walkingGrid, type StatDay } from './stats.ts';

const StatsChart = lazy(() => import('./stats-chart.tsx'));
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

async function load(client: Client, data: FantasyData, userId: string): Promise<StatDay[]> {
  const season = data.season as NonNullable<FantasyData['season']>;
  const tz = playerOf(data, userId).tz;
  const first = DateTime.fromISO(season.month, { zone: tz });
  const end = first.plus({ months: 1 });
  const [stats, hours] = await Promise.all([
    client
      .from('daily_stats')
      .select('local_date, steps, flights, status')
      .eq('user_id', userId)
      .gte('local_date', season.month)
      .lt('local_date', end.toISODate() ?? '')
      .order('local_date'),
    // At most 744 rows: one player, one month.
    client
      .from('hours')
      .select('hour_start_utc, steps')
      .eq('user_id', userId)
      .gte('hour_start_utc', first.toUTC().toISO() ?? '')
      .lt('hour_start_utc', end.toUTC().toISO() ?? ''),
  ]);
  if (stats.error) throw new Error(stats.error.message);
  if (hours.error) throw new Error(hours.error.message);
  const local = new Map<string, FantasyData['days'][number]['hours']>();
  for (const row of hours.data) {
    const date = toInstant(row.hour_start_utc).setZone(tz).toISODate() as string;
    const list = local.get(date) ?? [];
    list.push({ hourStartUtc: row.hour_start_utc, steps: row.steps });
    local.set(date, list);
  }
  const days = stats.data.map((d) => ({
    playerId: userId,
    date: d.local_date,
    steps: d.steps,
    flights: d.flights,
    voided: d.status === 'voided',
    hours: local.get(d.local_date) ?? [],
  }));
  // The same scoring as the matchup, modifiers included.
  const scored = { ...data, days };
  return days.map((day) => {
    const perHour = Array.from({ length: 24 }, () => 0);
    for (const h of day.hours) {
      const hour = toInstant(h.hourStartUtc).setZone(tz).hour;
      perHour[hour] = (perHour[hour] as number) + h.steps;
    }
    return {
      date: day.date,
      steps: day.voided ? 0 : day.steps,
      points: liveScore(scored, userId, day.date).totalHundredths,
      hours: perHour,
    };
  });
}

/** My season in numbers: score line, step bars, "When you walk" and season highs (B7). */
export function StatsTab({
  client,
  data,
  userId,
}: {
  client: Client;
  data: FantasyData;
  userId: string;
}) {
  const playing = data.season !== null && data.players.some((p) => p.id === userId);
  const query = useQuery({
    queryKey: ['stats', userId, data.season?.id],
    queryFn: () => load(client, data, userId),
    enabled: playing,
  });
  if (!playing) return <EmptyState message="Stats appear once you play a season." />;
  if (query.isError)
    return (
      <EmptyState
        message="Could not load your stats."
        actionLabel="Try again"
        onAction={() => void query.refetch()}
      />
    );
  if (!query.data) return <Skeleton />;
  const days = query.data;
  if (days.length === 0) return <EmptyState message="No synced days this season yet." />;
  const grid = walkingGrid(days);
  const most = Math.max(1, ...grid.flat());
  const peak = peakHour(grid);
  const highs = seasonHighs(days);
  return (
    <>
      <Card title="Season highs">
        <ul>
          {highs.points && (
            <li>
              Best score: {formatPoints(highs.points.points)} on {shortDate(highs.points.date)}
            </li>
          )}
          {highs.steps && (
            <li>
              Most steps: {highs.steps.steps.toLocaleString('en-US')} on{' '}
              {shortDate(highs.steps.date)}
            </li>
          )}
          <li>10K days: {highs.tenKDays}</li>
        </ul>
      </Card>
      <Card title="Daily score">
        <Suspense fallback={<Skeleton />}>
          <StatsChart days={days} kind="points" />
        </Suspense>
      </Card>
      <Card title="Steps per day">
        <Suspense fallback={<Skeleton />}>
          <StatsChart days={days} kind="steps" />
        </Suspense>
      </Card>
      <Card title="When you walk">
        <p className="text-footnote text-text-2 mb-2">
          {peak === null ? 'No hourly data yet.' : `You walk most around ${hourLabel(peak)}.`}
        </p>
        <div aria-hidden className="flex flex-col gap-px">
          {grid.map((row, day) => (
            <div key={WEEKDAYS[day]} className="flex items-center gap-px">
              <span className="text-caption text-text-2 w-8">{WEEKDAYS[day]}</span>
              {row.map((steps, hour) => (
                <span key={hour} className="bg-surface-2 h-4 flex-1">
                  <span className="bg-you block size-full" style={{ opacity: steps / most }} />
                </span>
              ))}
            </div>
          ))}
          <div className="text-caption text-text-2 ml-8 flex justify-between">
            <span>12 AM</span>
            <span>12 PM</span>
            <span>11 PM</span>
          </div>
        </div>
      </Card>
    </>
  );
}
