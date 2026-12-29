import { journeyProgress, ROUTES } from '@t2t/engine';
import { useState } from 'react';
import { Avatar } from '../components/avatar.tsx';
import { Button } from '../components/button.tsx';
import { Card } from '../components/card.tsx';
import { Field, inputClass } from '../components/field.tsx';
import { SegmentedControl } from '../components/segmented-control.tsx';
import type { Member } from '../crew/crew-data.ts';
import { avatarProps } from '../profile/avatar-value.ts';
import {
  formatMiles,
  miles,
  nextText,
  passedOn,
  PERIODS,
  type JourneyState,
  type PeriodLabel,
} from './model.ts';

export function ProgressSummary({ journey }: { journey: JourneyState }) {
  const progress = journeyProgress(journey.route, journey.meters);
  return (
    <div className="flex flex-col gap-1">
      <p className="text-headline">
        {formatMiles(progress.miles)} of {progress.totalMiles.toLocaleString('en-US')} mi
      </p>
      <div
        role="progressbar"
        aria-label={journey.route.name}
        aria-valuemin={0}
        aria-valuemax={progress.totalMiles}
        aria-valuenow={Math.floor(progress.miles)}
        className="bg-surface-2 h-2 overflow-hidden rounded-full"
      >
        <div
          className="bg-accent h-full"
          style={{ width: `${(100 * progress.miles) / progress.totalMiles}%` }}
        />
      </div>
      <p className="text-text-2">{nextText(progress.next, progress.miles)}</p>
    </div>
  );
}

export function Contributions({
  members,
  totals,
  userId,
  period,
  onPeriod,
  custom,
  onCustom,
}: {
  members: readonly Member[];
  totals: readonly { userId: string; meters: number }[] | undefined;
  userId: string;
  period: PeriodLabel;
  onPeriod: (p: PeriodLabel) => void;
  custom: { from: string; to: string };
  onCustom: (range: { from: string; to: string }) => void;
}) {
  const rows = members
    .map((m) => ({ ...m, meters: totals?.find((t) => t.userId === m.id)?.meters ?? 0 }))
    .sort((a, b) => b.meters - a.meters);
  const sum = rows.reduce((total, r) => total + r.meters, 0);
  const top = rows[0]?.meters || 1;
  return (
    <Card title="Who walked it">
      <SegmentedControl
        label="Distance period"
        options={PERIODS}
        value={period}
        onChange={onPeriod}
      />
      {period === 'Custom' && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Field
            label="From"
            type="date"
            value={custom.from}
            onChange={(event) => onCustom({ ...custom, from: event.target.value })}
          />
          <Field
            label="To"
            type="date"
            value={custom.to}
            onChange={(event) => onCustom({ ...custom, to: event.target.value })}
          />
        </div>
      )}
      <p className="text-headline mt-2">{formatMiles(miles(sum))} mi together</p>
      <ul>
        {rows.map((r) => (
          <li key={r.id} className="flex min-h-11 items-center gap-3">
            <Avatar name={r.name} color={r.color} {...avatarProps(r.avatar_url)} />
            <span className="flex-1">
              <span className={r.id === userId ? 'text-you font-semibold' : ''}>{r.name}</span>
              <span aria-hidden className="bg-surface-2 block h-1.5 rounded-full">
                <span
                  className="block h-full rounded-full"
                  style={{
                    width: `${(100 * r.meters) / top}%`,
                    background: `var(--player-${r.color % 10})`,
                  }}
                />
              </span>
            </span>
            <span className="text-callout">{formatMiles(miles(r.meters))} mi</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function Milestones({ journey }: { journey: JourneyState }) {
  return (
    <>
      {journey.milestones.map((m) => (
        <Card
          key={m.mile}
          caption={`Passed ${passedOn(m.passedAt)} · mile ${m.mile}`}
          title={m.city}
        />
      ))}
    </>
  );
}

export function RoutePicker({
  commissioner,
  onStart,
}: {
  commissioner: boolean;
  onStart: (routeId: string) => Promise<void>;
}) {
  const [route, setRoute] = useState(ROUTES[0]?.id ?? '');
  const [message, setMessage] = useState<string>();
  if (!commissioner) {
    return (
      <Card title="Next route">
        <p className="text-text-2">The commissioner picks the crew&apos;s next route.</p>
      </Card>
    );
  }
  return (
    <Card title="Pick a route">
      <div className="flex flex-col gap-2">
        <select
          aria-label="Route"
          value={route}
          onChange={(event) => setRoute(event.target.value)}
          className={inputClass}
        >
          {ROUTES.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name} ({r.waypoints.at(-1)?.mile.toLocaleString('en-US')} mi)
            </option>
          ))}
        </select>
        <Button
          onClick={() =>
            void onStart(route).catch((e: unknown) =>
              setMessage(e instanceof Error ? e.message : 'Could not start. Try again.'),
            )
          }
        >
          Start the Journey
        </Button>
        {message && <p role="status">{message}</p>}
      </div>
    </Card>
  );
}
