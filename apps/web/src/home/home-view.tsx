import { formatPoints, rankLeaderboard, type Period } from '@t2t/engine';
import { DateTime } from 'luxon';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { Card } from '../components/card.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { ModifierBadge } from '../components/modifier-badge.tsx';
import { ProgressRing } from '../components/progress-ring.tsx';
import { SegmentedControl } from '../components/segmented-control.tsx';
import { SyncChip } from '../components/sync-chip.tsx';
import type { HomeData } from './home-data.ts';
import { Leaderboard } from './leaderboard.tsx';

const SHORTCUT = `shortcuts://run-shortcut?name=${encodeURIComponent('Toe to Toe Sync')}`;
const PERIODS: Record<string, Period> = {
  Today: 'today',
  Yesterday: 'yesterday',
  Week: 'week',
  Month: 'month',
};

interface Props {
  data: HomeData;
  userId: string;
  now: DateTime<true>;
  /** Challenge and Journey cards. */
  children?: ReactNode;
}

export function HomeView({ data, userId, now, children }: Props) {
  const [label, setLabel] = useState('Today');
  const navigate = useNavigate();
  const today = rankLeaderboard(data.players, data.days, 'today', now).find((r) => r.id === userId);
  const steps = today?.steps ?? 0;
  const rows = rankLeaderboard(data.players, data.days, PERIODS[label] ?? 'today', now);

  const local = now.setZone(today?.tz);
  const modifierOn = (date: string | null) => data.modifiers?.find((m) => m.date === date)?.type;
  const todayModifier = modifierOn(local.toISODate());
  const nextModifier = modifierOn(local.plus({ days: 1 }).toISODate());

  return (
    <>
      <p className="text-text-2">
        {now.setZone(today?.tz).toFormat('ccc, LLL d', { locale: 'en-US' })}
      </p>
      {todayModifier && <ModifierBadge type={todayModifier} when="Today" />}
      {nextModifier && <ModifierBadge type={nextModifier} when="Tomorrow" />}
      <Card>
        <ProgressRing steps={steps} />
        <div className="mt-2 flex flex-col items-center">
          <p className="text-headline">{formatPoints(today?.points ?? 0)} pts</p>
          {steps < 10_000 && (
            <p className="text-text-2">{(10_000 - steps).toLocaleString('en-US')} to 10K</p>
          )}
          <SyncChip
            lastSyncedAt={data.lastSyncedAt}
            now={now.toISO() ?? ''}
            onClick={() => navigate('/sync-setup')}
          />
          <a
            href={SHORTCUT}
            className="rounded-card bg-accent text-on-accent flex h-[50px] w-full items-center justify-center font-semibold"
          >
            Sync now
          </a>
        </div>
      </Card>
      <Card title="Leaderboard">
        <div className="mb-2">
          <SegmentedControl
            label="Leaderboard period"
            options={Object.keys(PERIODS)}
            value={label}
            onChange={setLabel}
          />
        </div>
        {label === 'Today' && rows.every((r) => r.steps === 0) ? (
          <EmptyState message="Nobody has synced yet today. Be first." />
        ) : (
          <Leaderboard rows={rows} userId={userId} />
        )}
      </Card>
      <Card title="Today's matchup">
        <Link to="/fantasy" className="text-accent-text flex min-h-11 items-center font-semibold">
          See your matchup
        </Link>
      </Card>
      {children}
    </>
  );
}
